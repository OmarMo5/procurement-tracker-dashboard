// Simple login without a database: users live in an array (server/users.js).
// Passwords are stored as scrypt hashes; sessions are kept in memory.
import crypto from 'node:crypto';
import { USERS } from './users.js';

const COOKIE = 'qd_session';
const SESSION_HOURS = 12;
const sessions = new Map(); // token -> { username, name, exp }
const attempts = new Map(); // ip -> { count, reset }

export function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const hash = crypto.scryptSync(String(password), salt, 32).toString('hex');
  return `scrypt$${salt}$${hash}`;
}

// used when the username does not exist, so timing does not reveal valid usernames
const DUMMY = hashPassword(crypto.randomBytes(8).toString('hex'));

function check(password, stored) {
  const [algo, salt, hash] = String(stored || '').split('$');
  if (algo !== 'scrypt' || !salt || !hash) return false;
  const calc = crypto.scryptSync(String(password ?? ''), salt, 32);
  const want = Buffer.from(hash, 'hex');
  return want.length === calc.length && crypto.timingSafeEqual(calc, want);
}

export function verifyUser(username, password) {
  const u = USERS.find((x) => x.username.toLowerCase() === String(username ?? '').trim().toLowerCase());
  const ok = check(password, u?.hash ?? DUMMY);
  return u && ok ? u : null;
}

export function rateLimited(ip) {
  const now = Date.now();
  const a = attempts.get(ip);
  if (!a || a.reset < now) { attempts.set(ip, { count: 1, reset: now + 60_000 }); return false; }
  a.count += 1;
  return a.count > 6;
}
export const clearAttempts = (ip) => attempts.delete(ip);

export function createSession(user, remember = false, secure = false) {
  const token = crypto.randomBytes(32).toString('hex');
  const hours = remember ? 24 * 30 : SESSION_HOURS;
  sessions.set(token, { username: user.username, name: user.name || user.username, exp: Date.now() + hours * 3600_000 });
  return `${COOKIE}=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${hours * 3600}${secure ? '; Secure' : ''}`;
}

// true when the request came in over https (directly or through a tunnel / proxy)
export const isHttps = (req) => req.socket.encrypted || String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim() === 'https';

function tokenOf(req) {
  const m = (req.headers.cookie || '').match(new RegExp(`(?:^|;\\s*)${COOKIE}=([a-f0-9]{64})`));
  return m?.[1];
}

export function getSession(req) {
  const t = tokenOf(req);
  const s = t && sessions.get(t);
  if (!s) return null;
  if (s.exp < Date.now()) { sessions.delete(t); return null; }
  return s;
}

export function destroySession(req) {
  const t = tokenOf(req);
  if (t) sessions.delete(t);
  return `${COOKIE}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0`;
}
