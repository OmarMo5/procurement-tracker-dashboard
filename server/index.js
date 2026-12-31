// Live data server: watches the Excel source and serves the latest data to the dashboard, which asks for news every few seconds.
// The source workbook is only READ — never modified.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { parseWorkbook } from './parse.js';
import { sheetReader } from './sharepoint.js';
import { SOURCE_URL } from './secrets.js';
import { verifyUser, createSession, getSession, destroySession, rateLimited, clearAttempts, isHttps } from './auth.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CONFIG = path.join(ROOT, 'config.json');
const fileConfig = JSON.parse(fs.readFileSync(CONFIG, 'utf8'));
const config = {
  ...fileConfig,
  sourceUrl: process.env.SOURCE_URL ?? SOURCE_URL,
  localFile: process.env.SHEET_PATH ?? fileConfig.localFile,
  pollSeconds: Number(process.env.POLL_SECONDS ?? fileConfig.pollSeconds ?? 3),
  port: Number(process.env.API_PORT ?? process.env.PORT ?? fileConfig.port ?? 5050),
};

const state = {
  payload: null,       // last parsed data
  hash: null,
  version: 0,
  source: null,        // 'sharepoint' | 'file' | 'upload'
  lastCheck: null,
  lastChange: null,
  error: null,
};

// Exchange rates to SAR, the same for everyone. Read again when config.json changes, so a new rate needs no restart.
const rates = { m: 0, values: {} };
function exchangeRates() {
  try {
    const m = fs.statSync(CONFIG).mtimeMs;
    if (m !== rates.m) {
      const listed = JSON.parse(fs.readFileSync(CONFIG, 'utf8')).exchangeRates ?? {};
      rates.values = Object.fromEntries(Object.entries(listed).map(([k, v]) => [k.toUpperCase(), Number(v)]).filter(([, v]) => v > 0));
      rates.m = m;
    }
  } catch { /* the file is being saved: keep the last rates */ }
  return rates.values;
}

// A copy may be uploaded only while the sheet itself cannot be read
const canUpload = () => !state.payload || !!state.error || state.source === 'upload';

const statusInfo = () => ({
  version: state.version, source: state.source, lastCheck: state.lastCheck,
  lastChange: state.lastChange, error: state.error, pollSeconds: config.pollSeconds,
  hasData: !!state.payload, exchangeRates: exchangeRates(), canUpload: canUpload(),
});

function ingest(buf, source, at = new Date().toISOString()) {
  const hash = crypto.createHash('sha1').update(buf).digest('hex');
  state.lastCheck = at;
  if (hash === state.hash) { state.error = null; state.source = source; return false; }
  const parsed = parseWorkbook(buf, config); // throws on a sheet it cannot trust, and the data on screen stays as it was
  state.error = null;
  state.hash = hash;
  state.version += 1;
  state.source = source;
  state.lastChange = state.lastCheck;
  state.payload = { ...parsed, version: state.version, source, updatedAt: state.lastChange };
  // the full payload is ~2 MB of JSON: keep a gzipped copy (~10-15x smaller) so it travels fast over the tunnel
  state.payloadRaw = Buffer.from(JSON.stringify(state.payload));
  state.payloadGz = zlib.gzipSync(state.payloadRaw, { level: 6 });
  console.log(`[data] v${state.version} from ${source}: ${parsed.items.length} lines (sheet "${parsed.sheet}")`);
  return true;
}

// Last good copy of the sheet, so a restart shows data at once even if SharePoint is slow or down.
const cacheFile = path.join(ROOT, '.cache', crypto.createHash('sha1').update(config.sourceUrl || '').digest('hex').slice(0, 12) + '.xlsx');
function saveCache(buf) {
  try {
    fs.mkdirSync(path.dirname(cacheFile), { recursive: true });
    fs.writeFileSync(cacheFile + '.tmp', buf);
    fs.renameSync(cacheFile + '.tmp', cacheFile);
  } catch (e) { console.warn('[cache]', e.message); }
}
function loadCache() {
  if (!fs.existsSync(cacheFile)) return;
  try { ingest(fs.readFileSync(cacheFile), 'sharepoint', fs.statSync(cacheFile).mtime.toISOString()); }
  catch (e) { console.warn('[cache]', e.message); }
}

const readSheet = sheetReader(config.sourceUrl || '');
let busy = false;
let waitUntil = 0;
let lastGood = 0;
let sheetError = null; // why the newest version of the sheet was refused, until a newer one arrives
async function pollRemote() {
  if (busy || !config.sourceUrl || Date.now() < waitUntil) return;
  busy = true;
  try {
    const buf = await readSheet({ force: state.source === 'upload' });
    lastGood = Date.now();
    if (buf) {
      sheetError = null;
      try { if (ingest(buf, 'sharepoint')) saveCache(buf); }
      catch (e) { sheetError = e.message; throw e; }
    } else {
      state.lastCheck = new Date().toISOString();
      state.error = sheetError;
    }
  } catch (e) {
    if (e.waitSeconds) waitUntil = Date.now() + Math.min(e.waitSeconds, 600) * 1000;
    // a hiccup of a few seconds is not worth a warning: the next check usually works
    if (sheetError || !state.payload || Date.now() - lastGood > 45_000) {
      state.error = e.name === 'TimeoutError' || e.message === 'fetch failed' ? 'SharePoint could not be reached.' : e.message;
    }
    console.warn('[sharepoint]', e.message, e.cause?.code ?? '');
  } finally { busy = false; }
}

function watchLocal() {
  const file = config.localFile && path.resolve(ROOT, config.localFile);
  if (!file) return;
  const read = () => {
    try { ingest(fs.readFileSync(file), 'file'); }
    catch (e) { state.error = `Local file: ${e.message}`; }
  };
  read();
  // watchFile polls, which also works for OneDrive/SharePoint synced folders
  fs.watchFile(file, { interval: 1500 }, read);
  console.log(`[file] watching ${file}`);
}

// ---------- HTTP ----------
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.json': 'application/json' };
const DIST = path.join(ROOT, 'dist');
// static files are small and few: keep them (and their gzip) in memory, refreshed when the file changes
const staticCache = new Map();
function staticEntry(file) {
  const m = fs.statSync(file).mtimeMs;
  let e = staticCache.get(file);
  if (!e || e.m !== m) { const raw = fs.readFileSync(file); e = { m, raw, gz: zlib.gzipSync(raw) }; staticCache.set(file, e); }
  return e;
}
const staticBuf = (f) => staticEntry(f).raw;
const staticGz = (f) => staticEntry(f).gz;

const wantsGzip = (req) => /\bgzip\b/.test(req.headers['accept-encoding'] || '');

function json(res, code, body) {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
}

// send a buffer, gzipped when the browser accepts it
function sendBuf(req, res, type, raw, gz, extra = {}) {
  const headers = { 'Content-Type': type, Vary: 'Accept-Encoding', ...extra };
  if (wantsGzip(req)) {
    gz ??= zlib.gzipSync(raw);
    res.writeHead(200, { ...headers, 'Content-Encoding': 'gzip', 'Content-Length': gz.length });
    return res.end(gz);
  }
  res.writeHead(200, { ...headers, 'Content-Length': raw.length });
  res.end(raw);
}

const MAX_UPLOAD = 25 * 1024 * 1024;

// one bad request must never stop the server for everybody
const server = http.createServer((req, res) => {
  handle(req, res).catch((e) => {
    const bad = e instanceof URIError || e.code === 'ERR_INVALID_URL';
    if (!bad) console.error('[request]', e.message);
    if (res.headersSent) return res.destroy();
    json(res, bad ? 400 : 500, { error: bad ? 'Invalid address' : 'Something went wrong' });
  });
});

async function handle(req, res) {
  const url = new URL(req.url, 'http://x');

  // ----- auth -----
  if (url.pathname === '/api/login' && req.method === 'POST') {
    // behind the Cloudflare tunnel every request comes from localhost; use the visitor IP it forwards
    const local = /^(::1|127\.0\.0\.1|::ffff:127\.0\.0\.1)$/.test(req.socket.remoteAddress || '');
    // Render also puts its own proxy in front, and sets RENDER
    const ip = ((local || process.env.RENDER) && req.headers['cf-connecting-ip']) || req.socket.remoteAddress || '?';
    if (rateLimited(ip)) return json(res, 429, { error: 'Too many attempts — try again in a minute' });
    let body = {};
    try {
      let raw = '';
      for await (const c of req) { raw += c; if (raw.length > 4096) break; }
      body = JSON.parse(raw || '{}');
    } catch { return json(res, 400, { error: 'Invalid request' }); }
    const user = verifyUser(body.username, body.password);
    if (!user) return json(res, 401, { error: 'Incorrect email or password' });
    clearAttempts(ip);
    res.setHeader('Set-Cookie', createSession(user, body.remember === true, isHttps(req)));
    return json(res, 200, { username: user.username, name: user.name || user.username });
  }
  if (url.pathname === '/api/logout' && req.method === 'POST') {
    res.setHeader('Set-Cookie', destroySession(req));
    return json(res, 200, { ok: true });
  }
  const session = getSession(req);
  if (url.pathname === '/api/me') return session ? json(res, 200, { username: session.username, name: session.name }) : json(res, 401, { error: 'unauthorized' });
  if (url.pathname.startsWith('/api/') && !session) return json(res, 401, { error: 'unauthorized' });

  if (url.pathname === '/api/data') {
    if (!state.payload) return json(res, 200, { items: [], empty: true, ...statusInfo() });
    return sendBuf(req, res, 'application/json; charset=utf-8', state.payloadRaw, state.payloadGz, { 'Cache-Control': 'no-store' });
  }
  if (url.pathname === '/api/status') return json(res, 200, statusInfo());
  if (url.pathname === '/api/refresh' && req.method === 'POST') { await pollRemote(); return json(res, 200, statusInfo()); }
  if (url.pathname === '/api/upload' && req.method === 'POST') {
    if (!canUpload()) return json(res, 409, { error: 'The dashboard is reading the live sheet, so a copy is not needed' });
    const chunks = [];
    let size = 0;
    for await (const c of req) {
      size += c.length;
      if (size > MAX_UPLOAD) { res.setHeader('Connection', 'close'); return json(res, 413, { error: 'The file is larger than 25 MB' }); }
      chunks.push(c);
    }
    const file = Buffer.concat(chunks);
    if (!/^(504b|d0cf)/.test(file.toString('hex', 0, 2))) return json(res, 400, { error: 'This is not an Excel file' });
    try { ingest(file, 'upload'); return json(res, 200, statusInfo()); }
    catch (e) { return json(res, 400, { error: e.message }); }
  }

  // static (production build)
  let file = path.join(DIST, decodeURIComponent(url.pathname));
  if (file !== DIST && !file.startsWith(DIST + path.sep)) { res.writeHead(403); return res.end(); }
  if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(DIST, 'index.html');
  if (!fs.existsSync(file)) { res.writeHead(404); return res.end('Run "npm run build" first, or use "npm run dev".'); }
  const type = MIME[path.extname(file)] ?? 'application/octet-stream';
  const hashed = file.includes(`${path.sep}assets${path.sep}`); // vite file names change on every build
  const extra = { 'Cache-Control': hashed ? 'public, max-age=31536000, immutable' : 'no-cache' };
  if (/^(text|application\/json|image\/svg)/.test(type)) return sendBuf(req, res, type, staticBuf(file), staticGz(file), extra);
  res.writeHead(200, { 'Content-Type': type, ...extra });
  fs.createReadStream(file).on('error', () => res.destroy()).pipe(res);
}

server.on('error', (e) => {
  if (e.code !== 'EADDRINUSE') throw e;
  console.error(`\nThe dashboard is ALREADY RUNNING in another window (port ${config.port}).\nPress Ctrl+C in that window first, then run "npm start" again.\n`);
  process.exit(1);
});
server.listen(config.port, () => {
  console.log(`Dashboard API on http://localhost:${config.port}  (poll every ${config.pollSeconds}s)`);
  watchLocal();
  if (config.sourceUrl) {
    loadCache();
    const loop = async () => { await pollRemote(); setTimeout(loop, Math.max(2, config.pollSeconds) * 1000); };
    loop();
  }
});
