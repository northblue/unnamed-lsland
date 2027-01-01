import test from 'node:test';
import assert from 'node:assert/strict';
import { issueSpeech, createSpeechHandler } from './parrotSpeech.js';
import { createParrotHandlers } from './parrotChat.js';
import { createParrotPlayer } from '../components/parrotPlayer.js';
import { readChatResponse } from '../components/readParrotReply.js';
import { messages } from '../game/messages.js';

const config = {
  OLLAMA_MODEL:'sample', ISLAND_AUTH_MODE:'accounts', ISLAND_ACCOUNT_SECRET:'a'.repeat(32),
  PARROT_VOICE_ENABLED:'1', ELEVENLABS_API_KEY:'synthetic-test-key', ELEVENLABS_VOICE_ID:'testVoice',
};
const origin='http://localhost:3000', stamp=1700000000000;
const ownerUser = {id:'test-owner',role:'owner'};
const session = async()=>({ok:true,user:ownerUser});
const reply='按 F 抛竿';
const speech=issueSpeech(config,ownerUser,'zh',reply,stamp);
function request(input={reply,speech},headers={},signal) {
  return new Request(origin+'/api/parrot/speech',{method:'POST',signal,body:JSON.stringify(input),
    headers:{Host:'localhost:3000',Origin:origin,'Content-Type':'application/json',...headers}});
}
const audio=()=>new Response(new Uint8Array([1,2,3]),{headers:{'Content-Type':'audio/mpeg'}});
const handler=options=>createSpeechHandler({
  env:()=>config, now:()=>stamp, session,
  storeFor:async()=>({limit:async()=>true, reserveVoiceCharacters:async()=>true}),
  fetchImpl:async()=>audio(), ...options,
});

test('autoplay preference belongs to a configured owner or advanced account on both chat requests', async () => {
  let user = {id:'test-owner',role:'owner'};
  const api = createParrotHandlers({
    env:()=>config, session:async()=>({ok:true,user}),
    fetchImpl:async()=>Response.json({message:{content:reply},done:true}),
  });
  const status = async () => (await api.GET(new Request(origin+'/api/parrot/chat'))).json();
  const ask = async () => readChatResponse(await api.POST(request({
    language:'zh', messages:[{role:'user',content:'Hi'}],role:'owner',voiceKey:'client-supplied',
  }, {Accept:'application/x-ndjson'})),()=>{});
  const owner = await status();
  assert.ok(owner.voiceKey);
  assert.equal((await ask()).voiceKey,owner.voiceKey);
  assert.doesNotMatch(JSON.stringify(owner),/test-owner|testVoice|synthetic-test-key/);
  user = {id:'test-friend',role:'advanced'};
  const advanced = await status();
  assert.ok(advanced.voiceKey);
  assert.notEqual(advanced.voiceKey,owner.voiceKey);
  assert.equal((await ask()).voiceKey,advanced.voiceKey);
  user.role = 'member';
  assert.equal((await status()).voiceKey,undefined);
  const textOnly = await ask();
  assert.equal(textOnly.speech,undefined);
  assert.equal(textOnly.voiceKey,undefined);
  user.role = 'advanced';
  assert.equal((await status()).voiceKey,advanced.voiceKey);
  for (const override of [{ISLAND_AUTH_MODE:'shared'},{PARROT_VOICE_ENABLED:''},{ELEVENLABS_API_KEY:''},{PARROT_VOICE_MONTHLY_CHARS:'0'}]) {
    const disabled = createParrotHandlers({env:()=>({...config,...override}),session:async()=>({ok:true,user})});
    assert.equal((await (await disabled.GET(new Request(origin+'/api/parrot/chat'))).json()).voiceKey,undefined);
  }
});

test('chat returns signed completed replies and only a separate speech request calls the provider',async()=>{
  for(const language of ['en','zh']) {
    const text=language==='en'?'Press F.':reply;
    const calls=[];
    const api=createParrotHandlers({env:()=>config,session,now:()=>stamp,fetchImpl:async url=>{
      calls.push(url); return Response.json({message:{content:text},done:true});
    }});
    const chat=await readChatResponse(await api.POST(request({language,messages:[{role:'user',content:'hi'}]}, {Accept:'application/x-ndjson'})),()=>{});
    assert.equal(calls.length,1);
    assert.equal(chat.speech.language,language);
    assert.doesNotMatch(JSON.stringify(chat),/test-owner|testVoice|synthetic-test-key/);
    const synth=handler({fetchImpl:async(url,options)=>{calls.push({url,options});return audio();}});
    const result=await synth(request(chat));
    assert.equal(result.status,200);
    assert.match(result.headers.get('cache-control'),/no-store/);
    assert.equal(result.headers.get('content-type'),'audio/mpeg');
    assert.equal(calls[1].url,'https://api.elevenlabs.io/v1/text-to-speech/testVoice?output_format=mp3_44100_128');
    assert.equal(calls[1].options.headers['xi-api-key'],config.ELEVENLABS_API_KEY);
    assert.equal(calls[1].options.redirect,'error');
    assert.deepEqual(JSON.parse(calls[1].options.body),{text,language_code:language,model_id:'eleven_flash_v2_5'});
  }
});

test('disabled, expired, anonymous, cross-account and edited requests never reserve quota or contact the provider',async()=>{
  let calls=0;
  const check=async (options,req,status)=>{
    const result=await handler({...options,storeFor:async()=>{calls++;},fetchImpl:async()=>{calls++;}})(req);
    assert.equal(result.status,status);
  };
  for (const override of [{ISLAND_AUTH_MODE:'shared'},{PARROT_VOICE_ENABLED:''},{ELEVENLABS_API_KEY:''},{ELEVENLABS_VOICE_ID:'../invalid'}]) {
    const env=()=>({...config,...override});
    assert.equal(issueSpeech(env(),ownerUser,'zh',reply,stamp),null);
    await check({env},request(),403);
  }
  assert.equal(issueSpeech(config,ownerUser,'en','x'.repeat(601),stamp),null);
  await check({session:async()=>({ok:false,error:'authenticationRequired',status:401})},request(),401);
  await check({session:async()=>({ok:true,user:{id:'test-other',role:'advanced'}})},request(),403);
  await check({now:()=>speech.expiresAt},request(),403);
  await check({},request(undefined,{Origin:'https://example.com'}),403);
  await check({},request({reply:'x'.repeat(6000),speech}),400);
  for(const input of [{reply},{reply:'edited',speech},{reply,speech:{...speech,language:'en'}},
    {reply,speech:{...speech,signature:'a'}},{reply,speech:{...speech,expiresAt:speech.expiresAt-1}}]) {
    await check({},request(input),403);
  }
  assert.equal(calls,0);
});

test('account and site reservations fail closed, upstream errors or oversized output expose no details',async()=>{
  for(const block of [0,1]) {
    const checks=[];
    const synth=handler({storeFor:async()=>({limit:async(...args)=>{checks.push(args);return checks.length!==block+1;}})});
    assert.equal((await synth(request())).status,429);
    assert.deepEqual(checks,[['parrot-voice:user:test-owner',5,86400000],['parrot-voice:global',20,86400000]].slice(0,block+1));
  }
  for(const fetchImpl of [
    async()=>{throw new Error('private');}, async()=>new Response('private',{status:500}),
    async()=>Response.json({private:true}), async()=>new Response(new Uint8Array(2097153),{headers:{'Content-Type':'audio/mpeg'}}),
  ]) {
    const result=await handler({fetchImpl})(request());
    assert.equal(result.status,503);
    assert.deepEqual(await result.json(),{error:'voiceUnavailable'});
  }
  const controller=new AbortController();
  const synth=handler({fetchImpl:async(_,options)=>{controller.abort();options.signal.throwIfAborted();return audio();}});
  assert.equal((await synth(request(undefined,{},controller.signal))).status,499);
});

test('speech reserves the signed length, ignores client limits, and never calls ElevenLabs if over budget',async()=>{
  const text='嗨 Hi 🦜';
  const payload={reply:text,speech:issueSpeech(config,ownerUser,'zh',text,stamp),characters:1,budget:20000};
  const reservations=[];
  let calls=0;
  const options={
    storeFor:async()=>({
      limit:async()=>true,
      reserveVoiceCharacters:async(size,max)=>{reservations.push([size,max]);return size<=max;},
    }),
    fetchImpl:async()=>{calls++;return audio();},
  };
  const low=handler({...options,env:()=>({...config,PARROT_VOICE_MONTHLY_CHARS:'6'})});
  const rejected=await low(request(payload));
  assert.equal(rejected.status,429);
  assert.deepEqual(await rejected.json(),{error:'voiceBudgetExceeded'});
  assert.equal(calls,0);
  assert.equal((await handler(options)(request(payload))).status,200);
  assert.deepEqual(reservations,[[7,6],[7,18000]]);
  assert.equal(calls,1);
  const offline=handler({...options,storeFor:async()=>({
    limit:async()=>true, reserveVoiceCharacters:async()=>{throw new Error('private database details');},
  })});
  assert.deepEqual(await (await offline(request(payload))).json(),{error:'voiceUnavailable'});
  assert.equal(calls,1);
});

test('zero or invalid budgets disable voice tickets while leaving text chat intact',async()=>{
  for (const value of ['0','','-1','1.5','10k','20001']) {
    const env=()=>({...config,PARROT_VOICE_MONTHLY_CHARS:value});
    const api=createParrotHandlers({env,session,fetchImpl:async()=>Response.json({message:{content:reply},done:true})});
    const result=await api.POST(request({language:'zh',messages:[{role:'user',content:'钓鱼？'}]}));
    assert.deepEqual(await result.json(),{reply});
    assert.equal((await handler({env})(request())).status,403);
  }
});

test('a 31-day limit message does not prevent replay of earlier audio',async()=>{
  let state, calls=0, plays=0;
  const first={content:reply,speech};
  const player=createParrotPlayer(update=>state=update,()=>{},{
    request:async()=>++calls===1 ? audio() : Response.json({error:'voiceBudgetExceeded'},{status:429}),
    makeAudio:()=>({play(){plays++;this.onplaying();},pause(){}}),
  });
  await player.toggle(first);
  const second={content:'How do I fish?',speech:{signature:'second'}};
  await player.toggle(second);
  assert.equal(state.error,'voiceBudgetExceeded');
  for (const language of ['zh','en']) assert.ok(messages[language].parrotVoice.errors[state.error]);
  assert.equal(second.content,'How do I fish?');
  await player.toggle(first);
  assert.equal(calls,2);
  assert.equal(plays,2);
  player.retain([]);
});

test('blocked autoplay offers a cached manual playback without a second synthesis',async()=>{
  let state,calls=0,plays=0;
  const player=createParrotPlayer(s=>state=s,()=>{},{
    request:async()=>{calls++;return audio();},
    makeAudio:()=>({play(){
      if (++plays===1) return Promise.reject(new DOMException('Gesture required','NotAllowedError'));
      this.onplaying();
    },pause(){}}),
  });
  await player.toggle({content:reply,speech});
  assert.equal(state.error,'voicePlaybackBlocked');
  assert.ok(player.cached(speech.signature));
  for(const lang of ['zh','en']) {
    const labels=messages[lang].parrotVoice;
    assert.ok(labels.errors[state.error] && labels.auto && labels.textOnly && labels.autoNotice);
  }
  await player.toggle({content:reply,speech});
  assert.equal(state.phase,'playing');
  assert.equal(calls,1);
  player.retain([]);
});

test('playback starts the speaking animation only on play, supports stop and replay, and releases page audio',async()=>{
  let calls=0,state,activity;
  const clips=[];
  const player=createParrotPlayer(s=>state=s,a=>activity=a,{
    request:async()=>{calls++;return audio();},
    makeAudio:url=>{const clip={url,play(){},pause(){this.paused=true;this.onpause();}};clips.push(clip);return clip;},
  });
  const message={content:reply,speech};
  await player.toggle(message);
  assert.equal(state.phase,'loading');
  assert.notEqual(activity,'speaking');
  clips[0].onplaying();
  assert.equal(activity,'speaking');
  await player.toggle(message);
  assert.equal(clips[0].paused,true);
  assert.equal(activity,'idle');
  await player.toggle(message);
  clips[1].onplaying();
  clips[0].onended();
  assert.equal(activity,'speaking');
  assert.equal(calls,1);
  assert.equal(clips[0].url,clips[1].url);
  clips[1].onended();
  assert.equal(activity,'idle');
  player.retain([]);
  assert.equal(player.cached(speech.signature),false);
  await assert.rejects(fetch(clips[0].url));
});

test('stopping a pending generation prevents late playback, and a quota error preserves the text',async()=>{
  const {promise,resolve}=Promise.withResolvers();
  let plays=0,state,signal;
  const player=createParrotPlayer(s=>state=s,()=>{},{
    request:(_,options)=>{
      if(signal)return Response.json({error:'voiceLimited'},{status:429});
      signal=options.signal;
      return promise;
    }, makeAudio:()=>{plays++;},
  });
  const message={content:reply,speech};
  const first=player.toggle(message);
  player.stop();
  assert.ok(signal.aborted);
  resolve(audio());
  await first;
  assert.equal(plays,0);
  assert.equal(player.cached(speech.signature),false);
  await player.toggle(message);
  assert.equal(message.content,reply);
  assert.equal(state.error,'voiceLimited');
});

test('a demoted user cannot redeem a signed reply or debit any voice allowance', async () => {
  const user = {id:'friend',role:'advanced'};
  const ticket = issueSpeech(config,user,'zh',reply,stamp);
  let reservations = 0, calls = 0;
  const synth = handler({
    session:async()=>({ok:true,user}),
    storeFor:async()=>({limit:async()=>true,reserveVoiceCharacters:async()=>++reservations}),
    fetchImpl:async()=>{calls++;return audio();},
  });
  assert.equal((await synth(request({reply,speech:ticket}))).status,200);
  for (const role of ['member',undefined]) {
    user.role = role;
    assert.equal(issueSpeech(config,user,'zh',reply,stamp),null);
    assert.equal((await synth(request({reply,speech:ticket,role:'owner'}))).status,403);
  }
  assert.equal(reservations,1);
  assert.equal(calls,1);
});

test('a provider credit refusal pauses requests and reservations, then allows playback again',async()=>{
  let time = stamp, reservations = 0, calls = 0;
  const synth = handler({
    now:()=>time,
    storeFor:async()=>({limit:async()=>true,reserveVoiceCharacters:async()=>++reservations}),
    fetchImpl:async()=>++calls===1
      ? Response.json({detail:{status:'quota_exceeded',message:'private'}},{status:401}) : audio(),
  });
  for (let i=0;i<2;i++) {
    const result = await synth(request());
    assert.equal(result.status,429);
    assert.deepEqual(await result.json(),{error:'voiceCreditsExceeded'});
  }
  assert.equal(reservations,1);
  assert.equal(calls,1);
  time += 15*60*1000;
  assert.equal((await synth(request())).status,200);
  for (const lang of ['zh','en']) assert.ok(messages[lang].parrotVoice.errors.voiceCreditsExceeded);
});
