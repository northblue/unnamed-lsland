'use client';

import { useEffect, useState, useRef } from 'react';

export default function AuthControls({ text, onBeforeLogout }) {
  const [session, setSession] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const account=useRef(null);
  useEffect(() => {
    let disposed = false;
    const refresh = () => fetch('/api/auth/session', { cache: 'no-store' }).then(response => response.json())
      .then(value => { if (!disposed && typeof value.enabled === 'boolean') {
        if(account.current&&account.current!==value.user?.id){window.location.replace('/login');return;}
        if(value.mode==='accounts'&&value.authenticated)account.current=value.user?.id;
        setSession(value);
      } }).catch(() => {});
    const expired = () => {if(account.current)window.location.replace('/login');else setSession({ enabled: true, authenticated: false });};
    refresh();
    window.addEventListener('focus', refresh);
    window.addEventListener('unnamed-island-auth-required', expired);
    return () => { disposed = true; window.removeEventListener('focus', refresh); window.removeEventListener('unnamed-island-auth-required', expired); };
  }, []);
  if (!session?.enabled) return null;
  async function logout() {
    setBusy(true); setError('');
    try { await onBeforeLogout(); }
    catch { setError('logoutSave'); setBusy(false); return; }
    try {
      const response = await fetch('/api/auth/logout', { method: 'POST' });
      if (!response.ok) throw new Error();
      window.location.assign('/login');
    } catch { setError('authUnavailable'); setBusy(false); }
  }
  return <div className="auth-controls">
    {session.user&&<span>{session.user.name||session.user.username} · {text.roles[session.user.role]}</span>}
    {session.user?.role==='owner'&&<a href="/members">{text.manageInvites}</a>}
    {session.authenticated
      ? <button type="button" onClick={logout} disabled={busy}>{busy ? text.leaving : text.logout}</button>
      : <a href="/login" target="_blank" rel="noopener noreferrer">{text.relogin}</a>}
    {error && <p role="alert">{text.errors[error]}</p>}
  </div>;
}
