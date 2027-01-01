// Only the current page holds audio. Drop object URLs when their turns leave the chat.
export function createParrotPlayer(update, onActivity, {
  request = (...args) => fetch(...args), makeAudio = url => new Audio(url),
} = {}) {
  const cache = new Map();
  let active = null;

  function stop(error = '') {
    if (!active) return;
    const {controller, audio, key} = active;
    active = null;
    controller.abort();
    audio?.pause();
    onActivity('idle');
    update({key, phase:'idle', error});
  }

  function retain(turns) {
    const keys = new Set(turns.map(m => m.speech?.signature));
    if (active && !keys.has(active.key)) stop();
    for (const [key, url] of cache) {
      if (!keys.has(key)) {
        URL.revokeObjectURL(url);
        cache.delete(key);
      }
    }
  }

  async function toggle({content, speech}) {
    const key = speech.signature;
    if (active?.key === key) return stop();
    stop();
    const controller = new AbortController();
    const current = active = {key, controller};
    update({key, phase:'loading'});
    try {
      if (!cache.has(key)) {
        const response = await request('/api/parrot/speech', {
          method:'POST', headers:{'Content-Type':'application/json'},
          body:JSON.stringify({reply:content, speech}), signal:controller.signal,
        });
        if (!response.ok) {
          const code = (await response.json().catch(() => null))?.error;
          throw new Error(code || 'voiceUnavailable');
        }
        const blob = await response.blob();
        if (active !== current) return;
        cache.set(key, URL.createObjectURL(blob));
      }
      const audio = current.audio = makeAudio(cache.get(key));
      audio.onplaying = () => {
        if (active !== current) return;
        update({key, phase:'playing'});
        onActivity('speaking');
      };
      audio.onwaiting = () => {if (active === current) onActivity('idle');};
      audio.onended = audio.onpause = () => {if (active === current) stop();};
      audio.onerror = () => {if (active === current) stop('voiceUnavailable');};
      await audio.play();
    } catch (error) {
      if (active === current) {
        // Some browsers require a fresh gesture. The clip is already cached for the next click.
        const code = error.name === 'NotAllowedError' && cache.has(key) ? 'voicePlaybackBlocked'
          : ['voiceLimited','voiceBudgetExceeded','voiceCreditsExceeded','voiceExpired','authenticationRequired'].includes(error.message)
            ? error.message : 'voiceUnavailable';
        stop(code);
      }
    }
  }

  return {toggle, stop, retain, cached:key => cache.has(key)};
}
