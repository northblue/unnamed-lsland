'use client';

import { useEffect, useState } from 'react';
import EmailLogin from './EmailLogin';
import { messages } from '../game/messages';

function loginDestination(mode) {
  const next = new URLSearchParams(window.location.search).get('next');
  if (mode === 'accounts' && next === '/members') return '/members';
  return next === '/fish-preview' ? '/fish-preview' : '/';
}

export default function LoginForm() {
  const [language, setLanguage] = useState('zh');
  const [password, setPassword] = useState('');
  const [username,setUsername]=useState('');
  const [mode,setMode]=useState(null);
  const [emailLogin, setEmailLogin] = useState(false);
  const [expired, setExpired] = useState(false);
  const [previewInbox, setPreviewInbox] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const text = messages[language].auth;
  useEffect(() => {
    setExpired(new URLSearchParams(window.location.search).get('reason') === 'expired');
    try { if (localStorage.getItem('unnamed-island-language') === 'en') setLanguage('en'); } catch { /* Optional preference. */ }
    fetch('/api/auth/session', { cache: 'no-store' }).then(async response => {
      const status = await response.json();
      setMode(status.mode||'shared');
      setEmailLogin(status.mode==='accounts' && status.login==='email');
      setPreviewInbox(status.previewInbox || null);
      if (!response.ok) setError(status.error || 'authUnavailable');
      else if (!status.enabled || status.authenticated) window.location.replace(loginDestination(status.mode));
    }).catch(() => setError('authUnavailable'));
  }, []);
  useEffect(() => {
    document.documentElement.lang = language === 'zh' ? 'zh-CN' : 'en';
    document.title = text.title;
  }, [language, text.title]);
  function changeLanguage(next) {
    setLanguage(next);
    try { localStorage.setItem('unnamed-island-language', next); } catch { /* Optional preference. */ }
  }
  async function submit(event) {
    event.preventDefault(); setBusy(true); setError('');
    try {
      const response = await fetch('/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password,...(mode==='accounts'?{username}:{}) }) });
      const result = await response.json();
      if (!response.ok) { setError(result.error || 'authUnavailable'); return; }
      setPassword('');
      window.location.replace(loginDestination(mode));
    } catch { setError('authUnavailable'); }
    finally { setBusy(false); }
  }
  return <main className="login-shell">
    <section className="login-card">
      <nav className="login-languages" aria-label={text.language}>
        <button type="button" aria-pressed={language === 'zh'} onClick={() => changeLanguage('zh')}>{text.zhLabel}</button>
        <button type="button" aria-pressed={language === 'en'} onClick={() => changeLanguage('en')}>{text.enLabel}</button>
      </nav>
      <span className="login-mark" aria-hidden="true">◒</span>
      <h1>{text.heading}<span>Unnamed Island</span></h1>
      {mode && <p role="status">{expired ? messages[language].sessionExpired : emailLogin ? messages[language].emailLogin.intro : mode==='accounts' ? text.accountIntro : text.intro}</p>}
      {emailLogin ? <EmailLogin messages={messages[language]} previewInbox={previewInbox} onSuccess={() => window.location.replace(loginDestination(mode))} />
        : mode &&
      <form onSubmit={submit}>
        {mode==='accounts'&&<><label htmlFor="island-username">{text.username}</label><input id="island-username" name="username" autoComplete="username" required maxLength={30} value={username} onChange={e=>setUsername(e.target.value)} disabled={busy}/></>}
        <label htmlFor="island-password">{mode==='accounts'?text.accountPassword:text.password}</label>
        <input id="island-password" name="password" type="password" autoComplete="current-password" required
          maxLength={256} value={password} onChange={event => setPassword(event.target.value)} disabled={busy} />
        {error && <p className="login-error" role="alert">{text.errors[error] || text.errors.authUnavailable}</p>}
        <button className="login-submit" type="submit" disabled={busy||mode===null}>{busy ? text.entering : text.enter}</button>
      </form>}
      {!mode && error && <p className="login-error" role="alert">{text.errors.authUnavailable}</p>}
      {mode && <p className="login-note">{mode==='accounts'?text.accountNote:text.note}</p>}
      <a className="login-demo" href="/demo">{messages[language].demo.guestLink}</a>
    </section>
  </main>;
}
