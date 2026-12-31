import React, { useState } from 'react';
import { Icon } from './ui.jsx';
import Water, { TANK } from './Water.jsx';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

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
    if (!EMAIL.test(username)) { setErr('Enter a valid email address.'); return; }
    setErr(''); setBusy(true);
    try {
      const r = await fetch('/api/login', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password: form.password, remember }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { setErr(j.error || 'Sign-in failed. Try again.'); return; }
      // a host that only serves files answers every address with the page itself: that is not a sign-in
      if (!j.username) { setErr('The dashboard server is not running at this address.'); return; }
      setDone(true);
      setTimeout(() => onLogin(j), 1200);
    } catch {
      setErr('Could not reach the server. Check your connection and try again.');
    } finally { setBusy(false); }
  };

  // the water rises with each completed field and fills the screen on the way in
  const level = done ? 1.12 : 0.17 + (EMAIL.test(form.username.trim()) ? 0.06 : 0) + (form.password ? 0.06 : 0);

  return (
    <div className={`login ${done ? 'done' : ''}`}>
      <Water scene={TANK} level={level} />
      <header className="login-brand">
        <span className="login-mark"><Icon name="wave" size={22} stroke={2.4} /></span>
        Procurement Dashboard
      </header>

      <main className="login-main">
        <h1>Qiddiyah Water <span>Theme Park</span></h1>
        <p className="login-lead">Sign in to follow purchase orders, deliveries and invoices.</p>

        <form className="login-form" onSubmit={submit} noValidate>
          <div id="login-error" role="alert">
            {err && <p className="lf-error"><Icon name="alert" size={18} />{err}</p>}
          </div>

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

          <button className="lf-submit" type="submit" disabled={busy || done}>
            {(busy || done) && <span className="lf-spin" aria-hidden="true" />}
            {busy || done ? 'Signing in' : 'Sign in'}
          </button>
        </form>
      </main>

      <p className="lf-note"><Icon name="lock" size={15} />Access is limited to authorized users.</p>
    </div>
  );
}
