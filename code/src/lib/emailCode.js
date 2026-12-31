import { messages } from '../game/messages.js';

export function loginEmail(value) {
  const email = typeof value === 'string' ? value.trim().toLowerCase() : '';
  if (email.length > 254 || !/^(?!\.)(?!.*\.\.)[a-z0-9_'+.%-]+(?<!\.)@(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/.test(email)
    || email.endsWith('.invalid')) return null;
  return email;
}

export function loginMailer(env, origin, send = fetch) {
  // The local preview runner supplies a private inbox instead of a provider.
  if (env.ISLAND_PREVIEW_INBOX) {
    if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(origin) || env.PUBLIC_ORIGIN || env.APP_ORIGIN ||
        env.RESEND_API_KEY || !env.DATABASE_URL?.startsWith('postgresql://postgres@127.0.0.1:')) {
      throw new Error('authUnavailable');
    }
    return async (email, otp) => {
      const { writeFile } = await import('node:fs/promises');
      await writeFile(env.ISLAND_PREVIEW_INBOX, email + '\n' + otp + '\n', { mode: 0o600 });
    };
  }
  if (!env.RESEND_API_KEY || !env.RESEND_FROM_EMAIL) throw new Error('authUnavailable');
  // Recipients can see Reply-To. Only expose an explicitly configured address.
  const replyTo = loginEmail(env.RESEND_REPLY_TO);
  if (env.RESEND_REPLY_TO && !replyTo) throw new Error('authUnavailable');
  return async (email, otp) => {
    const { zh, en } = messages;
    const response = await send('https://api.resend.com/emails', {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(15000),
      headers: { Authorization: 'Bearer ' + env.RESEND_API_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: env.RESEND_FROM_EMAIL, to: [email],
        ...(replyTo ? { reply_to: replyTo } : {}),
        subject: zh.emailLogin.subject + ' / ' + en.emailLogin.subject,
        text: [zh, en].map(m => m.emailLogin.mail.replace('{code}', otp)).join('\n\n'),
      }),
    });
    if (!response.ok) throw new Error('deliveryFailed');
  };
}
