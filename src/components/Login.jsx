import React, { useState } from 'react';
import { Icon } from './ui.jsx';
import Water, { SEA } from './Water.jsx';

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
      setTimeout(() => onLogin(j), 950);
    } catch {
      setErr('Could not reach the server. Check your connection and try again.');
    } finally { setBusy(false); }
  };

  return (
    <div className={`login ${done ? 'done' : ''}`}>
      <header className="login-scene">
        <Water scene={SEA} dive={done ? 1 : 0} />
        <div className="login-brand">
          <span className="login-mark"><Icon name="wave" size={24} stroke={2.4} /></span>
          Procurement Dashboard
        </div>
        <div className="login-title">
          <h1>Qiddiyah Water <span>Theme Park</span></h1>
          <p>Purchase orders, deliveries and invoices in one place.</p>
        </div>
      </header>

      <main className="login-panel">
        <form className="login-form" onSubmit={submit} noValidate>
          <h2>Sign in</h2>
          <p className="lf-lead">Enter your email and password.</p>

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
        <p className="lf-note"><Icon name="lock" size={16} />Access is limited to authorized users.</p>
      </main>
    </div>
  );
}
