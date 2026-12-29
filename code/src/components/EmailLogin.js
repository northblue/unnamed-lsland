'use client';

import { useEffect, useState } from 'react';

export default function EmailLogin({ messages, previewInbox, onSuccess }) {
  const text = messages.emailLogin;
  const [email, setEmail] = useState('');
  const [otp, setOTP] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!seconds) return;
    const id = setTimeout(() => setSeconds(seconds - 1), 1000);
    return () => clearTimeout(id);
  }, [seconds]);

  async function submit(verify) {
    setBusy(true);
    setError('');
    try {
      const response = await fetch(verify ? '/api/auth/login' : '/api/auth/email-code', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(verify ? { email, otp } : { email }),
      });
      const data = await response.json();
      if (!response.ok) {
        setError(data.error || 'authUnavailable');
        return;
      }
      setOTP('');
      if (verify) onSuccess();
      else {
        setSent(true);
        setSeconds(60);
      }
    } catch {
      setError('authUnavailable');
    } finally { setBusy(false); }
  }

  return <form onSubmit={event => { event.preventDefault(); submit(sent); }}>
    {previewInbox && <p className="preview-mailbox">
      {previewInbox === 'local' ? text.previewLocal : text.previewTemporary}
    </p>}
    <label htmlFor="island-email">{text.email}</label>
    <input id="island-email" type="email" name="email" autoComplete="email" required maxLength={254}
      value={email} onChange={e => setEmail(e.target.value)} readOnly={sent} disabled={busy} />
    {sent && <>
      <p className="login-note" role="status">{previewInbox ? text.previewSent : text.sent}</p>
      <label htmlFor="island-code">{text.code}</label>
      <input id="island-code" name="otp" type="text" required autoFocus inputMode="numeric"
        autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} value={otp}
        onChange={e => setOTP(e.target.value.replace(/[^0-9]/g, ''))} disabled={busy} />
      <div className="code-options">
        <button type="button" disabled={busy} onClick={() => { setSent(false); setOTP(''); setError(''); }}>{text.change}</button>
        <button type="button" disabled={busy || seconds > 0} onClick={() => submit(false)}>
          {seconds > 0 ? text.wait.replace('{seconds}', seconds) : text.resend}
        </button>
      </div>
    </>}
    {error && <p className="login-error" role="alert">{text.errors[error] || messages.auth.errors[error] || messages.auth.errors.authUnavailable}</p>}
    <button className="login-submit" type="submit" disabled={busy}>
      {busy ? messages.accounts.working : sent ? messages.auth.enter : previewInbox ? text.previewSend : text.send}
    </button>
  </form>;
}
