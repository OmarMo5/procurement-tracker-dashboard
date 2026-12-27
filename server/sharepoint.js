// Downloads the shared workbook from a SharePoint / OneDrive "anyone with the link" URL.
// It opens the link first (to get the anonymous guest session cookie), then asks for ?download=1.
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36';

export async function downloadShared(shareUrl) {
  const jar = new Map();
  const cookieHeader = () => [...jar].map(([k, v]) => `${k}=${v}`).join('; ');

  async function go(url, depth = 0) {
    const res = await fetch(url, {
      redirect: 'manual',
      signal: AbortSignal.timeout(60_000), // a hung connection must not block later checks
      headers: { 'User-Agent': UA, Accept: '*/*', ...(jar.size ? { Cookie: cookieHeader() } : {}) },
    });
    const set = typeof res.headers.getSetCookie === 'function' ? res.headers.getSetCookie() : [];
    for (const c of set) {
      const pair = c.split(';')[0];
      const i = pair.indexOf('=');
      if (i > 0) jar.set(pair.slice(0, i).trim(), pair.slice(i + 1).trim());
    }
    const loc = res.headers.get('location');
    if (res.status >= 300 && res.status < 400 && loc && depth < 12) {
      await res.arrayBuffer().catch(() => {});
      return go(new URL(loc, url).href, depth + 1);
    }
    return res;
  }

  const base = shareUrl.split('?')[0];
  const isShareLink = /sharepoint\.com\/:[a-z]:\//i.test(base) || /1drv\.ms/i.test(base);

  if (isShareLink) {
    const open = await go(base);
    await open.arrayBuffer().catch(() => {});
  }
  const res = await go(isShareLink ? `${base}?download=1` : shareUrl);
  if (!res.ok) throw new Error(`SharePoint responded ${res.status} ${res.statusText}`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length < 4 || buf[0] !== 0x50 || buf[1] !== 0x4b) {
    throw new Error('The link did not return an Excel file (check that sharing is "Anyone with the link").');
  }
  return buf;
}
