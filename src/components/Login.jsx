import React, { useState } from 'react';
import { Icon } from './ui.jsx';

// Fine parallel water lines, computed once: the only decoration on the page.
const LINES = Array.from({ length: 22 }, (_, i) => {
  const amp = 8 + i * 1.5;
  const y0 = 20 + i * 17;
  let d = '';
  for (let x = 0; x <= 800; x += 20) {
    const y = y0 + amp * Math.sin(x / 135 + i * 0.17) + amp * 0.45 * Math.sin(x / 62 - i * 0.11);
    d += `${x ? 'L' : 'M'}${x} ${y.toFixed(1)}`;
  }
  return d;
});

export default function Login({ onLogin }) {
  const [form, setForm] = useState({ username: '', password: '' });
  const [remember, setRemember] = useState(false);
  const [showPw, setShowPw] = useState(false);
  const [caps, setCaps] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [err, setErr] = useState('');

  const set = (k) => (e) => { setForm((f) => ({ ...f, [k]: e.target.value })); if (err) setErr(''); };
  const capsCheck = (e) => setCaps(!!e.getModifierState?.('CapsLock'));

  const submit = async (e) => {
    e.preventDefault();
    if (busy || done) return;
    const username = form.username.trim();
    if (!username || !form.password) { setErr('Enter your email and password.'); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(username)) { setErr('Enter a valid email address.'); return; }
    setErr(''); setBusy(true);
    try {
      const r = await fetch('/api/login', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password: form.password, remember }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { setErr(j.error || 'Sign-in failed. Try again.'); return; }
      setDone(true);
      setTimeout(() => onLogin(j), 300);
    } catch {
      setErr('Could not reach the server. Check your connection and try again.');
    } finally { setBusy(false); }
  };

  return (
    <div className={`login ${done ? 'done' : ''}`}>
      <aside className="login-side">
        <div className="login-mark"><Icon name="wave" size={24} stroke={2} /></div>
        <div className="login-intro">
          <h1>Qiddiyah Water Theme Park</h1>
          <p>Purchase orders, deliveries and invoices in one place.</p>
        </div>
        <svg className="login-lines" viewBox="0 0 800 420" preserveAspectRatio="none" aria-hidden="true">
          {LINES.map((d, i) => <path key={i} d={d} pathLength="1" style={{ '--i': i }} />)}
        </svg>
      </aside>

      <main className="login-main">
        <form className="login-form" onSubmit={submit} noValidate>
          <h2>Sign in</h2>
          <p className="muted">Procurement dashboard</p>

          <label className="lf-label" htmlFor="email">Email address</label>
          <input id="email" className="lf-input" name="email" type="email" autoComplete="username" autoFocus spellCheck={false}
            value={form.username} onChange={set('username')} aria-invalid={!!err} aria-describedby="login-error" />

          <label className="lf-label" htmlFor="password">Password</label>
          <div className="lf-pw">
            <input id="password" className="lf-input" name="password" type={showPw ? 'text' : 'password'} autoComplete="current-password"
              value={form.password} onChange={set('password')} onKeyUp={capsCheck} onKeyDown={capsCheck}
              aria-invalid={!!err} aria-describedby="login-error" />
            <button type="button" onClick={() => setShowPw((v) => !v)} aria-label={showPw ? 'Hide password' : 'Show password'}>
              <Icon name={showPw ? 'eyeOff' : 'eye'} size={18} />
            </button>
          </div>
          {caps && <p className="lf-caps">Caps Lock is on</p>}

          <label className="lf-check">
            <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
            Keep me signed in for 30 days
          </label>

          <div id="login-error" className="lf-error" role="alert">{err}</div>

          <button className="lf-submit" type="submit" disabled={busy || done}>{busy || done ? 'Signing in…' : 'Sign in'}</button>
          <p className="lf-note muted">Access is limited to authorized users.</p>
        </form>
      </main>
    </div>
  );
}
