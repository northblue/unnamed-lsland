import test from 'node:test';
import assert from 'node:assert/strict';
import { createParrotHandlers } from './parrotChat.js';
import { knowledgePrompt } from './parrotRag.js';
import { readChatResponse } from '../components/readParrotReply.js';

const origin = 'http://localhost:3000';
function request(language='zh') {
  return new Request(origin+'/api/parrot/chat', {
    method:'POST', headers:{Host:'localhost:3000',Origin:origin,Accept:'application/x-ndjson','Content-Type':'application/json'},
    body:JSON.stringify({language,messages:[{role:'user',content:'hut?'}],context:{wood:4,stone:2}}),
  });
}
const config = {OLLAMA_MODEL:'test',PARROT_RAG_ENABLED:'1'};
const passage = {id:'hut',title:'小屋 / Hut',text:'按 E。Press E.',embedding:[123]};
const service = (fetchImpl, overrides={}) => createParrotHandlers({
  env:()=>config, retrieve:async()=>[passage], fetchImpl, ...overrides,
});

test('stream shows split UTF-8 before completion, then returns only the answer and references', async () => {
  let output, sent;
  const upstream = new ReadableStream({start(c) {output=c;}});
  const api = service(async (_,options) => {
    sent = JSON.parse(options.body);
    return new Response(upstream);
  });
  const received = await api.POST(request());
  assert.match(received.headers.get('content-type'),/ndjson/);
  const {promise,resolve} = Promise.withResolvers();
  const events = [];
  const done = readChatResponse(received, text=>{events.push(text);resolve(text);});
  const encode = text=>new TextEncoder().encode(text);
  const first = encode('{"message":{"thinking":"internal","content":"差');
  output.enqueue(first.slice(0,-1));
  output.enqueue(first.slice(-1));
  output.enqueue(encode('两块木头"}}\n'));
  assert.equal(await promise,'差两块木头');
  assert.equal(sent.stream,true);
  assert.match(sent.messages[0].content,/"missingForOneHut":\{"wood":2,"stone":1\}/);
  assert.match(sent.messages[1].content,/按 E/);
  assert.doesNotMatch(sent.messages[1].content,/Press E|embedding/);
  output.enqueue(encode('{"message":{"content":"和一块石头。"}}\r\n{"done":true}'));
  output.close();
  assert.deepEqual(await done,{reply:'差两块木头和一块石头。',sources:[{id:'hut',title:passage.title}]});
  assert.deepEqual(events,['差两块木头','差两块木头和一块石头。']);
});

test('RAG retains English, single-language and unmarked passages',()=>{
  assert.doesNotMatch(knowledgePrompt([passage],'en'),/按 E/);
  assert.match(knowledgePrompt([passage],'en'),/Press E/);
  for(const text of ['按 E。','Press E.','地点在这里']) {
    assert.ok(knowledgePrompt([{...passage,text}],'en').includes(text));
    assert.ok(knowledgePrompt([{...passage,text}],'zh').includes(text));
  }
});

test('partial, invalid and oversized streams never become completed answers or expose errors',async()=>{
  for (const end of ['', 'not json', '{"error":"secret"}', 'x'.repeat(66000), JSON.stringify({message:{content:'x'.repeat(1601)},done:true})]) {
    const api=service(async()=>new Response('{"message":{"content":"incomplete"}}\n'+end));
    await assert.rejects(readChatResponse(await api.POST(request()),()=>{}),/^Error: aiUnavailable$/);
  }
  await assert.rejects(readChatResponse(new Response(null,{status:401}),()=>{}),/authenticationRequired/);
  await assert.rejects(readChatResponse(new Response('{"delta":"hi"}\n',{headers:{'content-type':'application/x-ndjson'}}),()=>{}),/aiUnavailable/);
});

test('stream timeout and cancellation release the same concurrency slot as legacy chat',async()=>{
  let calls=0;
  const {promise,resolve}=Promise.withResolvers();
  const hang=async(_,options)=>new Promise((_,reject)=>options.signal.addEventListener('abort',()=>{reject(new Error('private'));resolve();}));
  const api=service((...args)=>++calls===1?hang(...args):new Response('{"message":{"content":"ok"},"done":true}\n'));
  const res=await api.POST(request());
  assert.equal((await api.POST(request())).status,429);
  await res.body.cancel();
  await promise;
  await new Promise(r=>setImmediate(r));
  assert.equal((await readChatResponse(await api.POST(request()),()=>{})).reply,'ok');
  const timed=service(hang,{timeoutMs:10});
  await assert.rejects(readChatResponse(await timed.POST(request()),()=>{}),/aiTimeout/);
});

test('instant name reply streams once, respects login, and retains optional owner playback', async () => {
  const env = () => ({...config, ISLAND_AUTH_MODE:'accounts', ISLAND_ACCOUNT_SECRET:'s'.repeat(32),
    PARROT_VOICE_ENABLED:'1', ELEVENLABS_API_KEY:'fake-key', ELEVENLABS_VOICE_ID:'testVoice'});
  let signedIn = false;
  const api = service(async()=>assert.fail('no upstream call'),{
    env, session:async()=>signedIn ? {ok:true,user:{role:'owner',id:'test-owner'}} : {ok:false,status:401,error:'authenticationRequired'},
  });
  const ask = () => new Request(request(),{body:JSON.stringify({
    language:'en',messages:[{role:'user',content:'What is the name of this island?'}],context:{islandName:'Moon Bay'},
  })});
  assert.equal((await api.POST(ask())).status,401);
  signedIn = true;
  const deltas = [];
  const answer = await readChatResponse(await api.POST(ask()), part=>deltas.push(part));
  assert.deepEqual(deltas,['Our island is called “Moon Bay”!']);
  assert.equal(answer.reply,deltas[0]);
  assert.ok(answer.voiceKey && answer.speech);
});
