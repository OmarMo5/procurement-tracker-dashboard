import React, { useCallback, useEffect, useState } from 'react';
import App from './App.jsx';
import Login from './components/Login.jsx';

export default function Root() {
  const [user, setUser] = useState(undefined); // undefined = checking

  useEffect(() => {
    fetch('/api/me').then((r) => (r.ok ? r.json() : null)).then(setUser).catch(() => setUser(null));
  }, []);

  const logout = useCallback(async () => {
    try { await fetch('/api/logout', { method: 'POST' }); } catch { /* ignore */ }
    setUser(null);
  }, []);

  if (user === undefined) return <div className="boot"><span className="boot-ring" /></div>;
  if (!user) return <Login onLogin={setUser} />;
  return <App user={user} onLogout={logout} onExpired={() => setUser(null)} />;
}
