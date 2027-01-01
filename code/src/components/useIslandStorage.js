'use client';

import { useCallback, useRef, useState } from 'react';

async function readResponse(response, saving = false) {
  if (response.ok) return response.json();
  const error = response.status === 401 ? 'authenticationRequired'
    : (await response.json().catch(() => null))?.error || 'databaseUnavailable';
  // On initial load there is no playable scene or unsaved state. The page
  // handles sign-in directly, even if AuthControls has not loaded a session yet.
  if (saving && (error === 'authenticationRequired' || error === 'accountChanged')) {
    window.dispatchEvent(new Event('unnamed-island-auth-required'));
  }
  throw new Error(error);
}

export function useIslandStorage() {
  const [saveStatus, setSaveStatus] = useState('loading');
  const [saveError, setSaveError] = useState(null);
  const revision = useRef(null);
  const queue = useRef(Promise.resolve());
  const conflict = useRef(false);
  const accountId = useRef(null);

  const load = useCallback(async () => {
    // Finish the previous scene's queued writes before loading its replacement.
    // This matters during hot reload while tree growth saves every second.
    await queue.current.catch(() => {});
    let record;
    try { record = await readResponse(await fetch('/api/island', { cache: 'no-store' })); }
    catch (error) { setSaveStatus('error'); setSaveError(error.message); throw error; }
    revision.current = record.revision;
    accountId.current=record.accountId??null;
    conflict.current = false;
    setSaveStatus('saved'); setSaveError(null);
    return record.state;
  }, []);

  const save = useCallback((state) => {
    const task = queue.current.catch(() => {}).then(async () => {
      if (conflict.current) throw new Error('saveConflict');
      if (revision.current === null) throw new Error('databaseUnavailable');
      setSaveStatus('saving');
      const record = await readResponse(await fetch('/api/island', {
        method: 'PUT', keepalive: true, headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ revision: revision.current, state,...(accountId.current?{accountId:accountId.current}:{}) }),
      }), true);
      revision.current = record.revision;
      setSaveStatus('saved'); setSaveError(null);
      return record.state;
    }).catch((error) => {
      if (['saveConflict','accountChanged','authenticationRequired'].includes(error.message)) conflict.current = true;
      setSaveStatus('error'); setSaveError(error.message);
      throw error;
    });
    queue.current = task;
    return task;
  }, []);

  const getAccountId = useCallback(() => accountId.current, []);
  return { load, save, saveStatus, saveError, getAccountId };
}
