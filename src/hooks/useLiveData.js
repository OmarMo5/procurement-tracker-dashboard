import { useEffect, useRef, useState, useCallback } from 'react';

const CHECK_MS = 2000;

// Keeps the dashboard in sync by asking the server for its data version every few seconds and
// downloading the data only when it changed. Plain requests on purpose: Cloudflare quick tunnels
// hold back streamed responses (Server-Sent Events), which left the page empty after sign-in.
export function useLiveData(onExpired) {
  const expiredRef = useRef(onExpired);
  expiredRef.current = onExpired;
  const [data, setData] = useState(null);
  const [status, setStatus] = useState({});
  const [conn, setConn] = useState('connecting'); // connecting | live | offline
  const [pulse, setPulse] = useState(0);
  const lastVersion = useRef(0);

  useEffect(() => {
    let timer;
    let alive = true;
    let fails = 0;

    const get = async (url, ms) => {
      const r = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(ms) });
      if (r.status === 401) { alive = false; expiredRef.current?.(); throw new Error('expired'); }
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return r.json();
    };

    let running = false;
    const check = async () => {
      if (running) return;
      running = true;
      clearTimeout(timer);
      try {
        const s = await get('/api/status', 15000);
        if (!alive) return;
        fails = 0;
        setConn('live');
        setStatus(s);
        if (s.hasData && s.version !== lastVersion.current) {
          const d = await get('/api/data', 60000);
          if (!alive) return;
          if (lastVersion.current) setPulse((p) => p + 1);
          lastVersion.current = d.version;
          setData(d);
        }
      } catch {
        // one lost request is normal on a weak network; two in a row means we are offline
        if (alive && ++fails >= 2) setConn('offline');
      }
      running = false;
      if (alive) timer = setTimeout(check, CHECK_MS);
    };
    check();
    // browsers slow down hidden tabs: catch up as soon as the page is looked at again
    const onShow = () => { if (!document.hidden && alive) check(); };
    document.addEventListener('visibilitychange', onShow);
    return () => { alive = false; clearTimeout(timer); document.removeEventListener('visibilitychange', onShow); };
  }, []);

  const refresh = useCallback(async () => {
    try {
      const r = await fetch('/api/refresh', { method: 'POST' });
      if (r.status === 401) { expiredRef.current?.(); return; }
      if (r.ok) setStatus(await r.json());
    } catch { /* offline: the regular check shows it */ }
  }, []);

  const upload = useCallback(async (file) => {
    const r = await fetch('/api/upload', { method: 'POST', body: await file.arrayBuffer() });
    if (r.status === 401) { expiredRef.current?.(); return; }
    const j = await r.json();
    if (!r.ok) throw new Error(j.error || 'Upload failed');
    setStatus(j);
  }, []);

  return { data, status, conn, pulse, refresh, upload };
}
