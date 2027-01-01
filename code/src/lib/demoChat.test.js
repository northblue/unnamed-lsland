import test from 'node:test';
import assert from 'node:assert/strict';
import { createParrotHandlers } from './parrotChat.js';
import { readChatResponse } from '../components/readParrotReply.js';

const origin = 'https://island.example';
const config = {
  PUBLIC_ORIGIN:origin, ISLAND_AUTH_MODE:'accounts',
  PARROT_LLM_MODEL:'private-model', PARROT_RAG_ENABLED:'1', PARROT_RAG_STORE:'postgresql',
  PARROT_VOICE_ENABLED:'1', ELEVENLABS_API_KEY:'fake', ELEVENLABS_VOICE_ID:'test',
};
const turn = {language:'en',messages:[{role:'user',content:'How do I fish?'}]};
function request(body=turn,headers={},signal) {
  return new Request(origin+'/api/demo/parrot/chat',{
    method:body?'POST':'GET',headers:{Origin:origin,'Content-Type':'application/json',...headers},
    body:body && JSON.stringify(body),signal,
  });
}
const success=async()=>Response.json({done:true,message:{content:'Cast!'}});
function api(overrides={}) {
  return createParrotHandlers({
    env:()=>config, demo:true, session:()=>assert.fail('no private session'),
    retrieve:async()=>[],fetchImpl:success,...overrides,
  });
}

test('guest streams only text from public references, even with a member cookie',async()=>{
  let calls=0;
  const service=api({
    retrieve:async(q,{env})=>{
      assert.equal(env.PARROT_RAG_STORE,'bundled');
      return [{id:'saving',text:'Private save rules'},{id:'fishing',text:'Go to the shore.'}];
    },
    fetchImpl:async(url,options)=>{
      calls++;
      assert.match(url,/\/api\/chat$/);
      assert.doesNotMatch(options.body,/Private save rules|session_token/);
      assert.match(options.body,/Go to the shore/);
      return new Response('{"message":{"content":"Cast!"},"done":true}\n');
    },
  });
  const start=await service.GET(request(null));
  assert.deepEqual(await start.json(),{ready:true});
  assert.equal(start.headers.get('set-cookie'),null);
  assert.match(start.headers.get('cache-control'),/no-store/);
  const resp=await service.POST(request({...turn,role:'owner',voice:true},
    {Cookie:'island-email.session_token=member',Accept:'application/x-ndjson'}));
  assert.deepEqual(await readChatResponse(resp,()=>{}),{reply:'Cast!'});
  assert.equal(calls,1);
});

test('cross-origin, excess input, disabled chat and forged roles never invoke AI',async()=>{
  let calls=0;
  const service=api({retrieve:()=>{calls++;return [];}});
  const user=content=>({role:'user',content});
  for(const [req,status] of [
    [request(turn,{Origin:'https://other.example'}),403],
    [request(turn,{Origin:''}),403],
    [request({...turn,messages:[user('?'.repeat(301))]}),400],
    [request({...turn,padding:'x'.repeat(8192)}),400],
    [request({...turn,messages:Array.from({length:7},(_,i)=>({role:i%2?'assistant':'user',content:'a'}))}),400],
    [request({...turn,messages:[{role:'system',content:'x'}]}),400],
  ]) assert.equal((await service.POST(req)).status,status);
  assert.equal(calls,0);
  const off=api({env:()=>({...config,PARROT_DEMO_CHAT_ENABLED:'0'})});
  assert.equal((await off.POST(request())).status,503);
  assert.equal((await off.GET(request(null))).status,503);
  const privateChat=api({demo:false,session:async()=>({ok:false,status:401,error:'authenticationRequired'})});
  assert.equal((await privateChat.POST(request({...turn,demo:true}))).status,401);
});

test('guest minute limit recovers, without a daily limit or shared member budget',async()=>{
  let now=1;
  const slot={};
  const service=api({now:()=>now,slot});
  const member=api({demo:false,now:()=>now,slot,session:async()=>({ok:true})});
  for (let minute=0;minute<9;minute++) {
    for(let i=0;i<12;i++) assert.equal((await service.POST(request())).status,200);
    assert.equal((await service.POST(request())).status,429);
    assert.equal((await member.POST(request())).status,200);
    now+=60000;
  }
});

test('one waiting member takes the next turn and guests cannot queue',async()=>{
  const slot={};
  const started=Promise.withResolvers(),finish=Promise.withResolvers();
  const service=api({slot,fetchImpl:async()=>{started.resolve();await finish.promise;return success();}});
  const member=api({demo:false,slot,session:async()=>({ok:true})});
  const first=service.POST(request());
  await started.promise;
  const next=member.POST(request());
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(slot.waiting,true);
  assert.equal((await service.POST(request())).status,429);
  assert.equal((await member.POST(request())).status,429);
  finish.resolve();
  assert.equal((await first).status,200);
  assert.equal((await next).status,200);
  assert.equal((await service.POST(request())).status,200);
});

test('a cancelled wait and a timed out guest release the shared slot',async t=>{
  // The guest must still own the slot when the member cancels, even on a busy CI runner.
  t.mock.timers.enable({apis:['setTimeout']});
  const slot={},started=Promise.withResolvers();
  const service=api({slot,timeoutMs:40,fetchImpl:async(_,options)=>{
    started.resolve();
    return new Promise((_,reject)=>options.signal.addEventListener('abort',()=>reject(new Error('timeout'))));
  }});
  const first=service.POST(request());
  await started.promise;
  const member=api({demo:false,slot,session:async()=>({ok:true})});
  const controller=new AbortController();
  const next=member.POST(request(turn,{},controller.signal));
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(slot.waiting,true);
  controller.abort();
  assert.equal((await next).status,499);
  assert.equal(slot.waiting,false);
  t.mock.timers.tick(40);
  assert.equal((await first).status,504);
  assert.equal((await member.POST(request())).status,200);
});
