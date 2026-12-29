'use client';

import { useEffect, useState } from 'react';
import { messages } from '../game/messages';

async function request(path, method = 'GET', body) {
  const response = await fetch(path, {
    cache: 'no-store', method,
    ...(body ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}),
  });
  if (response.status === 401) window.location.replace('/login?next=/members');
  const data = await response.json();
  if (!response.ok) throw new Error(data.error);
  return data;
}

function status(item) {
  if (item.usedAtMs) return 'used';
  if (item.revoked) return 'revoked';
  return item.expiresAtMs <= Date.now() ? 'expired' : 'available';
}

function NewLink({ invitation, text, roles }) {
  const [feedback, setFeedback] = useState('');
  async function copy() {
    try {
      await navigator.clipboard.writeText(invitation.url);
      setFeedback('copied');
    } catch {
      document.getElementById('new-invite-link').select();
      setFeedback('manualCopy');
    }
  }
  return <div className="invite-link">
    <label htmlFor="new-invite-link"><strong>{roles[invitation.role]} · #{invitation.id.slice(0, 6)}</strong>　{text.linkOnce}</label>
    <div className="member-actions">
      <input id="new-invite-link" value={invitation.url} readOnly onFocus={event => event.target.select()} />
      <button type="button" onClick={copy}>{text.copy}</button>
    </div>
    <small role="status">{text[feedback]}</small>
  </div>;
}

export default function MemberInvitations() {
  const [language, setLanguage] = useState('zh');
  const [lists, setLists] = useState(null);
  const [role, setRole] = useState('member');
  const [link, setLink] = useState(null);
  const [pending, setPending] = useState(null);
  const [promoted, setPromoted] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(true);
  const { accounts: text, auth } = messages[language];
  const roles = auth.roles;

  async function refresh() {
    const [{ members }, { invitations }] = await Promise.all([
      request('/api/members'), request('/api/invitations'),
    ]);
    setLists({ members, invitations });
    setLink(previous => previous && invitations.some(item => item.id === previous.id && status(item) === 'available') ? previous : null);
  }

  async function act(operation) {
    setBusy(true);
    setError('');
    setPromoted('');
    setPending(null);
    try {
      if (operation) await operation();
      await refresh();
    } catch (err) {
      if (['forbidden', 'authenticationRequired', 'notFound'].includes(err.message)) {
        setLists(null);
        setLink(null);
      }
      setError(err.message);
    } finally { setBusy(false); }
  }

  useEffect(() => {
    try { if (localStorage.getItem('unnamed-island-language') === 'en') setLanguage('en'); } catch {}
    act();
  }, []);

  function createInvite() {
    act(async () => {
      const data = await request('/api/invitations', 'POST', { role });
      setLink(data.invitation);
    });
  }

  function confirm() {
    act(async () => {
      if (pending.kind === 'promote') {
        await request('/api/members', 'PATCH', { id: pending.id, role: 'advanced' });
        setPromoted(pending.username);
      } else {
        await request('/api/invitations', 'DELETE', { id: pending.id });
        if (link?.id === pending.id) setLink(null);
      }
    });
  }

  function action(kind, item) {
    const promote = kind === 'promote';
    if (pending?.kind !== kind || pending.id !== item.id) {
      return <button disabled={busy} onClick={() => setPending({ kind, id: item.id, username: item.username })}>{text[kind]}</button>;
    }
    return <div className="member-confirm">
      <span role="status">{promote ? text.confirmPromote.replace('{username}', item.username) : text.confirmRevoke}</span>
      <button onClick={() => setPending(null)}>{text.cancel}</button>
      <button className="member-primary" onClick={confirm}>{promote ? text.confirm : text.revokeNow}</button>
    </div>;
  }

  return <main className="login-shell members-shell" lang={language === 'zh' ? 'zh-CN' : 'en'}>
    <section className="login-card invitation-card">
      <header>
        <a href="/">← {text.back}</a>
        <nav className="login-languages" aria-label={auth.language}>
          {['zh', 'en'].map(key => <button key={key} aria-pressed={language === key}
            onClick={() => setLanguage(key)}>{auth[key + 'Label']}</button>)}
        </nav>
      </header>
      <h1>{text.manage}</h1>
      {error && <p className="login-error" role="alert">{text.errors[error] || text.errors.authUnavailable}</p>}
      {!lists && (busy ? <p role="status">{text.working}</p> : <button onClick={() => act()}>{text.refresh}</button>)}
      {lists && <>
        <section className="invite-form">
          <div className="member-actions">
            <label htmlFor="invite-role">{text.chooseRole}</label>
            <select id="invite-role" disabled={busy} value={role} onChange={e => setRole(e.target.value)}>
              <option value="member">{roles.member}</option>
              <option value="advanced">{roles.advanced}</option>
            </select>
            <button className="member-primary" disabled={busy} onClick={createInvite}>{text.create}</button>
          </div>
          <p>{text.inviteNote}</p>
          {link && <NewLink key={link.id} invitation={link} text={text} roles={roles} />}
        </section>
        <header>
          <h2>{text.members} · {lists.members.length}</h2>
          <button disabled={busy} onClick={() => act()}>{text.refresh}</button>
        </header>
        <p>{text.roleNote}</p>
        {promoted && <p role="status">{text.promoted.replace('{username}', promoted)}</p>}
        <ul>{lists.members.map(member => <li key={member.id}>
          <div className="member-id"><strong>{member.name}</strong><small>@{member.username}{member.ownEmail && ' · ' + member.ownEmail}</small></div>
          <span className="member-role" data-role={member.role}>{roles[member.role]}</span>
          {member.disabled ? <span>{text.disabled}</span> : member.role === 'member' && action('promote', member)}
        </li>)}</ul>
        <h2>{text.history}</h2>
        {!lists.invitations.length && <p>{text.empty}</p>}
        <ul>{lists.invitations.map(item => <li key={item.id}>
          <div className="member-id">{roles[item.role]} · #{item.id.slice(0, 6)}
            <small>{text.expires} · {new Date(item.expiresAtMs).toLocaleString(language === 'zh' ? 'zh-CN' : 'en-AU')}</small>
          </div>
          <span>{text[status(item)]}</span>
          {status(item) === 'available' && action('revoke', item)}
        </li>)}</ul>
      </>}
    </section>
  </main>;
}
