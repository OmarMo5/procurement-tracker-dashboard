// Downloads the shared workbook from a SharePoint / OneDrive "anyone with the link" URL.
// It opens the link first (to get the anonymous guest session cookie), then asks for ?download=1.
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36';

// Returns read(): the first call downloads the workbook. Later calls only ask SharePoint whether the file has a
// new version (one small request) and download it when it has. read() gives the file, or null when nothing changed.
export function sheetReader(shareUrl) {
  const base = shareUrl.split('?')[0];
  const isShareLink = /sharepoint\.com\/:[a-z]:\//i.test(base) || /1drv\.ms/i.test(base);
  let jar = new Map();
  let file = null; // { url, etag } of the last download

  async function go(url, method = 'GET', depth = 0) {
    const cookie = [...jar].map(([k, v]) => `${k}=${v}`).join('; ');
    const res = await fetch(url, {
      method,
      redirect: 'manual',
      signal: AbortSignal.timeout(method === 'HEAD' ? 15_000 : 60_000), // a hung connection must not block later checks
      headers: { 'User-Agent': UA, Accept: '*/*', ...(cookie ? { Cookie: cookie } : {}) },
    });
    for (const c of res.headers.getSetCookie()) {
      const pair = c.split(';')[0];
      const i = pair.indexOf('=');
      if (i > 0) jar.set(pair.slice(0, i).trim(), pair.slice(i + 1).trim());
    }
    const loc = res.headers.get('location');
    if (res.status >= 300 && res.status < 400 && loc && depth < 12) {
      await res.arrayBuffer().catch(() => {});
      return go(new URL(loc, url).href, method, depth + 1);
    }
    return { res, url };
  }

  async function take({ res, url }) {
    if (!res.ok) {
      const e = new Error(`SharePoint responded ${res.status} ${res.statusText}`);
      if (res.status === 429 || res.status === 503) e.waitSeconds = Number(res.headers.get('retry-after')) || 10; // it asks for fewer requests
      throw e;
    }
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length < 4 || buf[0] !== 0x50 || buf[1] !== 0x4b) {
      throw new Error('The link did not return an Excel file (check that sharing is "Anyone with the link").');
    }
    const etag = res.headers.get('etag');
    file = etag ? { url, etag } : null;
    return buf;
  }

  return async function read({ force = false } = {}) {
    if (file && !force) {
      // SharePoint ignores If-None-Match on shared files, but a HEAD request names the current version
      const { res, url } = await go(file.url, 'HEAD');
      const etag = res.ok && res.headers.get('etag');
      if (etag && etag === file.etag) return null;
      if (etag) return take(await go(url));
      if (res.status === 429 || res.status === 503) return take({ res, url });
      // the guest session ended or the file moved: open the link again
    }
    file = null;
    jar = new Map();
    if (isShareLink) await (await go(base)).res.arrayBuffer().catch(() => {});
    return take(await go(isShareLink ? `${base}?download=1` : shareUrl));
  };
}
