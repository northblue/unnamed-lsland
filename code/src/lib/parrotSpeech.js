import { createHmac, timingSafeEqual } from 'node:crypto';
import { checkIslandRequest } from './requestAccess.js';
import { requestSession } from './requestSession.js';
import { boundedBytes, boundedJson } from './llmProvider.js';

const headers = {'Cache-Control':'private, no-store'};
const error = (code, status) => Response.json({error:code}, {status, headers});
const day = 24 * 60 * 60 * 1000;
const lifetime = 30 * 60 * 1000;

// Keep some headroom for other uses of the same ElevenLabs account. A typo
// in a configured limit must never silently increase the allowed spend.
function characterBudget(env) {
  const value = env.PARROT_VOICE_MONTHLY_CHARS ?? '18000';
  return /^\d+$/.test(value) && Number(value) <= 20000 ? Number(value) : 0;
}

function canSpeak(env, user) {
  return !!user?.id && ['owner','advanced'].includes(user.role)
    && env.ISLAND_AUTH_MODE === 'accounts' && env.PARROT_VOICE_ENABLED === '1'
    && characterBudget(env) > 0
    && env.ISLAND_ACCOUNT_SECRET?.length >= 32 && !!env.ELEVENLABS_API_KEY?.trim()
    && /^[A-Za-z0-9_-]{1,128}$/.test(env.ELEVENLABS_VOICE_ID || '');
}

// An account-scoped browser preference, never a credential for synthesis.
export function autoVoiceKey(env, user) {
  if (!canSpeak(env, user)) return null;
  return createHmac('sha256', env.ISLAND_ACCOUNT_SECRET)
    .update('parrot-auto-voice:' + user.id).digest('hex');
}

// Bind playback to a completed parrot answer without saving the chat or accepting arbitrary text.
export function issueSpeech(env, user, language, reply, now) {
  if (!canSpeak(env, user) || !['zh','en'].includes(language)
      || typeof reply !== 'string' || !reply.trim() || reply.length > 600) return null;
  const expiresAt = now + lifetime;
  const signature = createHmac('sha256', env.ISLAND_ACCOUNT_SECRET)
    .update(JSON.stringify(['parrot-voice-v1', user.id, env.ELEVENLABS_VOICE_ID, language, reply, expiresAt]))
    .digest('hex');
  return {language, expiresAt, signature};
}

function validSpeech(env, user, reply, speech, now) {
  if (!Number.isSafeInteger(speech?.expiresAt) || speech.expiresAt <= now || speech.expiresAt > now + lifetime
      || typeof speech.signature !== 'string' || !/^[a-f0-9]{64}$/.test(speech.signature)) return false;
  const expected = issueSpeech(env, user, speech.language, reply, speech.expiresAt - lifetime);
  return !!expected && timingSafeEqual(Buffer.from(speech.signature, 'hex'), Buffer.from(expected.signature, 'hex'));
}

async function accountStore(request, env) {
  const {accountRuntime} = await import('./identityRuntime.js');
  return accountRuntime(request, env).store;
}

export function createSpeechHandler({
  env = () => process.env, session = requestSession, storeFor = accountStore,
  now = Date.now, fetchImpl = fetch, timeoutMs = 15000,
} = {}) {
  // A TTS-only key cannot read the subscription. Back off on an explicit credit
  // refusal so the next question doesn't spend another local reservation.
  let retryAt = 0;
  return async function POST(request) {
    const config = env();
    if (!checkIslandRequest(request, true, config)) return error('localOnly', 403);
    const auth = await session(request, config);
    if (!auth.ok) return error(auth.error, auth.status);
    if (!canSpeak(config, auth.user)) return error('voiceUnavailable', 403);
    if (request.headers.get('content-type')?.split(';')[0].trim() !== 'application/json') return error('invalidRequest', 400);
    let body;
    try { body = await boundedJson(request.body, 4096); }
    catch { return error('invalidRequest', 400); }
    const {reply, speech} = body ?? {};
    if (!validSpeech(config, auth.user, reply, speech, now())) return error('voiceExpired', 403);
    if (now() < retryAt) return error('voiceCreditsExceeded', 429);
    if (request.signal.aborted) return error('cancelled', 499);
    try {
      // Reserve before synthesis. A failed or cancelled upstream call may already have cost credits.
      const store = await storeFor(request, config);
      if (!await store.limit('parrot-voice:user:' + auth.user.id, 5, day)
          || !await store.limit('parrot-voice:global', 20, day)) return error('voiceLimited', 429);
      if (request.signal.aborted) return error('cancelled', 499);
      // Use the exact signed input sent below. UTF-16 counts a surrogate pair as
      // two units, which is conservative for emoji and supplementary characters.
      if (!await store.reserveVoiceCharacters(reply.length, characterBudget(config))) {
        return error('voiceBudgetExceeded', 429);
      }
      const signal = AbortSignal.any([request.signal, AbortSignal.timeout(timeoutMs)]);
      signal.throwIfAborted();
      const response = await fetchImpl('https://api.elevenlabs.io/v1/text-to-speech/' + config.ELEVENLABS_VOICE_ID + '?output_format=mp3_44100_128', {
        method:'POST', signal, redirect:'error', cache:'no-store',
        headers:{'Content-Type':'application/json', Accept:'audio/mpeg', 'xi-api-key':config.ELEVENLABS_API_KEY.trim()},
        body:JSON.stringify({text:reply, model_id:'eleven_flash_v2_5', language_code:speech.language}),
      });
      if (!response.ok) {
        const reason = await boundedJson(response.body, 4096).catch(() => null);
        if (reason?.detail?.status === 'quota_exceeded' || reason?.error?.code === 'quota_exceeded') {
          retryAt = now() + 15 * 60 * 1000;
          return error('voiceCreditsExceeded', 429);
        }
        return error('voiceUnavailable', 503);
      }
      if (response.headers.get('content-type')?.split(';')[0] !== 'audio/mpeg') {
        await response.body?.cancel();
        return error('voiceUnavailable', 503);
      }
      const audio = await boundedBytes(response.body, 2 * 1024 * 1024);
      if (!audio.length || signal.aborted) throw new Error('voiceUnavailable');
      return new Response(audio, {headers:{...headers, 'Content-Type':'audio/mpeg', 'X-Content-Type-Options':'nosniff'}});
    } catch {
      return request.signal.aborted ? error('cancelled', 499) : error('voiceUnavailable', 503);
    }
  };
}
