import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {PrismaClient} from '@prisma/client';
import {PrismaD1} from '@prisma/adapter-d1';
import {createIdentity} from './identity.js';
import {createAccountStore} from './accountStore.js';
import {d1AccountDriver} from './accountDriver.js';
import {requestSession} from './requestSession.js';
import {createAccountHandlers} from './accountHandlers.js';
import {createIslandHandlers} from './islandHandlers.js';
import {createParrotHandlers} from './parrotChat.js';
import {createSpeechHandler,issueSpeech} from './parrotSpeech.js';
import {createIslandState} from '../game/islandState.js';

const env={ISLAND_AUTH_MODE:'accounts',ISLAND_ACCOUNT_SECRET:'synthetic-accounts-test-secret-0123456789abcdef'};
const origin='http://localhost:3000',password='synthetic-owner-password';
const request=(path,body,cookie,source=origin)=>new Request(origin+path,{method:body===undefined?'GET':'POST',headers:{Origin:source,'Content-Type':'application/json',...(cookie?{Cookie:cookie}:{})},...(body!==undefined?{body:JSON.stringify(body)}:{})});
const cookieFrom=response=>response.headers.getSetCookie().map(c=>c.split(';')[0]).join('; ');

function fixture({migrate=true,deliverCode,now}={}){
 const login=deliverCode?'email':'password';
 const config={...env,ISLAND_ACCOUNT_LOGIN:login};
 const db=new DatabaseSync(':memory:');db.exec('PRAGMA foreign_keys=ON');
 for(const name of ['0001_island_persistence.sql','0002_fishing_catches.sql','0003_seaside_pond.sql'])db.exec(readFileSync(new URL('../../migrations/'+name,import.meta.url),'utf8'));
 const state=createIslandState();state.name='Preserved original island';state.wood=37;
 db.prepare('INSERT INTO "Island" (id,name,wood,"resourceState",buildings,"updatedAt",revision) VALUES (?,?,?,?,?,?,?)').run('local-island',state.name,state.wood,JSON.stringify(state.resources),'[]','2026-11-28T00:00:00+00:00',9);
 const original=db.prepare('SELECT * FROM "Island"').get();
 if(migrate)for(const name of ['0004_personal_accounts.sql','0005_invitation_role.sql']){
   db.exec(readFileSync(new URL('../../migrations/'+name,import.meta.url),'utf8'));
 }
 const prepare=(sql,args=[])=>{
  const stmt=db.prepare(sql);
  return {bind:(...values)=>prepare(sql,values),all:async()=>({results:stmt.all(...args)}),raw:async()=>[stmt.columns().map(c=>c.name),...stmt.all(...args).map(row=>Object.values(row))],run:async()=>({meta:{changes:stmt.run(...args).changes}})};
 };
 const binding={prepare,batch:async commands=>{
  db.exec('BEGIN IMMEDIATE');try{const out=[];for(const c of commands)out.push(await c.all());db.exec('COMMIT');return out;}catch(e){db.exec('ROLLBACK');throw e;}
 }};
 const prisma=new PrismaClient({adapter:new PrismaD1(binding)});
 const store=createAccountStore(d1AccountDriver(binding),{secret:env.ISLAND_ACCOUNT_SECRET,login,now});
 const identity=createIdentity({prisma,origin,secret:env.ISLAND_ACCOUNT_SECRET,deliverCode});
 const runtime=()=>({prisma,store,identity});
 const session=(req,config)=>requestSession(req,config,{runtime});
 const handlers=createAccountHandlers({env:()=>config,runtime,session});
 return {db,original,prisma,store,identity,runtime,session,handlers,close:async()=>{await prisma.$disconnect();db.close();}};
}
async function owner(f){await f.store.bootstrap({username:'island_owner',name:'岛主',password},{claimLegacy:true});const response=await f.handlers.login(request('/api/auth/login',{username:'island_owner',password}));assert.equal(response.status,200);return cookieFrom(response);}
async function member(f,name){const invite=await f.store.invite((await f.prisma.user.findUnique({where:{username:'island_owner'}})).id);await f.store.redeem({token:invite.token,username:name,password});const login=await f.handlers.login(request('/api/auth/login',{username:name,password}));assert.equal(login.status,200);return cookieFrom(login);}

test('D1 voice budget is shared across accounts and expires one reservation at a time, even across month boundaries',async()=>{
  const start=Date.UTC(2026,0,31,23,59), day=86400000;
  let stamp=start, calls=0;
  const now=()=>stamp, f=fixture({now});
  const saved=f.db.prepare('SELECT * FROM "Island"');
  const before=saved.get();
  const config={...env,PARROT_VOICE_ENABLED:'1',PARROT_VOICE_MONTHLY_CHARS:'10',ELEVENLABS_API_KEY:'fake-key',ELEVENLABS_VOICE_ID:'testVoice'};
  const read=async(userId,reply)=>{
    const user={id:userId,role:userId==='owner'?'owner':'advanced'};
    const speech=issueSpeech(config,user,'zh',reply,stamp);
    const synth=createSpeechHandler({
      env:()=>config,now,session:async()=>({ok:true,user}),storeFor:async()=>f.store,
      fetchImpl:async()=>{
        if (++calls===1) throw new Error('unconfirmed provider charge');
        return new Response('test',{headers:{'content-type':'audio/mpeg'}});
      },
    });
    return synth(request('/api/parrot/speech',{reply,speech}));
  };
  try {
    assert.equal((await read('owner','第一条回复')).status,503);
    stamp+=day;
    assert.equal((await read('friend','第二条回复！')).status,429);
    assert.equal((await read('friend','第二条回复')).status,200);
    stamp=start+31*day-1;
    assert.deepEqual(await (await read('owner','嗨')).json(),{error:'voiceBudgetExceeded'});
    stamp++;
    assert.equal((await read('owner','第三条回复！')).status,429);
    assert.equal((await read('owner','第三条回复')).status,200);
    assert.equal(calls,3);
    stamp+=day;
    assert.equal((await read('friend','第四条回复')).status,200);
    assert.equal(calls,4);
    const rows=f.db.prepare("SELECT * FROM AuthAttempt WHERE id LIKE 'voice-chars:%'").all();
    assert.equal(rows.length,3);
    assert.ok(rows.every(row=>/^voice-chars:[a-f0-9]{32}$/.test(row.id) && row.count===5));
    assert.deepEqual(saved.get(),before);
  }finally{await f.close();}
});

test('shared mode reads and saves an unmigrated legacy schema with the new generated client',async()=>{
 const f=fixture({migrate:false});try{
  const handlers=createIslandHandlers({getPrisma:()=>f.prisma,env:()=>({})});
  const before=await handlers.GET(request('/api/island'));assert.equal(before.status,200);const record=await before.json();assert.equal(record.state.wood,37);
  const response=await handlers.PUT(new Request(request('/api/island',{revision:record.revision,state:{...record.state,wood:38}}),{method:'PUT'}));
  assert.equal(response.status,200);assert.equal((await response.json()).state.wood,38);
  assert.equal(f.db.prepare("SELECT count(*) AS n FROM pragma_table_info('Island') WHERE name='ownerId'").get().n,0);
 }finally{await f.close();}
});

test('account migration preserves legacy state; explicit owner bootstrap claims it once without changing revision',async()=>{
 const f=fixture();try{
  const cookie=await owner(f);const stored=f.db.prepare('SELECT * FROM "Island" WHERE id=?').get('local-island');
  const {ownerId,...legacy}=stored;assert.ok(ownerId);assert.deepEqual(legacy,{...f.original});
  assert.equal(f.db.prepare('SELECT count(*) AS n FROM "Island"').get().n,1);
  assert.equal((await f.session(request('/api/island',undefined,cookie),env)).user.role,'owner');
  await assert.rejects(f.store.bootstrap({username:'other_owner',password},{claimLegacy:true}));
  assert.equal(f.db.prepare('SELECT count(*) AS n FROM "User"').get().n,1);
 }finally{await f.close();}
});
test('real Better Auth cookies are HttpOnly, old shared cookies cannot log in, and sign-out revokes the stored session',async()=>{
 const f=fixture();try{
  const cookie=await owner(f);assert.ok(cookie.includes('island-identity'));
  const loggedIn=await f.session(request('/api/island',undefined,cookie),env);assert.ok(loggedIn.ok);
  assert.equal((await f.session(request('/api/island',undefined,'island_session=old-shared-token'),env)).status,401);
  const bad=await f.handlers.login(request('/api/auth/login',{username:'island_owner',password:'wrong-password'}));assert.equal(bad.status,401);
  const out=await f.handlers.logout(request('/api/auth/logout',{},cookie));assert.equal(out.status,200);
  assert.equal((await f.session(request('/api/island',undefined,cookie),env)).status,401);
  assert.equal(f.db.prepare('SELECT count(*) AS n FROM "Session"').get().n,0);
  assert.ok(!JSON.stringify(loggedIn).includes('password'));
 }finally{await f.close();}
});
test('HTTPS personal cookies are Secure/HttpOnly and expired sessions stop authorizing requests',async()=>{
 const f=fixture();try{
  await owner(f);const secureOrigin='https://island.example';
  const identity=createIdentity({prisma:f.prisma,origin:secureOrigin,secret:env.ISLAND_ACCOUNT_SECRET});
  const response=await identity.api.signInUsername({headers:new Headers({Origin:secureOrigin}),body:{username:'island_owner',password},asResponse:true});
  assert.equal(response.status,200);const cookies=response.headers.getSetCookie().join(';');assert.match(cookies,/HttpOnly/i);assert.match(cookies,/Secure/i);assert.match(cookies,/SameSite=Lax/i);
  const cookie=cookieFrom(await f.handlers.login(request('/api/auth/login',{username:'island_owner',password})));
  await f.prisma.session.updateMany({data:{expiresAt:new Date(0)}});
  assert.equal((await f.session(request('/api/island',undefined,cookie),env)).status,401);
 }finally{await f.close();}
});
test('an invite is single-use; duplicates roll back, expired and revoked links fail, and registration cannot choose owner',async()=>{
 const f=fixture();try{
  await owner(f);const actor=(await f.prisma.user.findUnique({where:{username:'island_owner'}})).id;
  const invite=await f.store.invite(actor);
  await assert.rejects(f.store.redeem({token:invite.token,username:'island_owner',password}));
  assert.equal(f.db.prepare('SELECT "usedBy" FROM "Invitation" WHERE id=?').get(invite.id).usedBy,null);
  const result=await f.store.redeem({token:invite.token,username:'friend_a',password,role:'owner',ownerId:actor});assert.equal(result.role,'member');
  await assert.rejects(f.store.redeem({token:invite.token,username:'friend_b',password}));
  const revoked=await f.store.invite(actor);await f.store.revoke(actor,revoked.id);await assert.rejects(f.store.redeem({token:revoked.token,username:'friend_c',password}));
  const expired=await f.store.invite(actor);f.db.prepare('UPDATE "Invitation" SET "expiresAtMs"=0 WHERE id=?').run(expired.id);await assert.rejects(f.store.redeem({token:expired.token,username:'friend_d',password}));
  assert.equal(f.db.prepare('SELECT count(*) AS n FROM "User"').get().n,2);
  assert.equal(f.db.prepare('SELECT count(*) AS n FROM "Island"').get().n,2);
 }finally{await f.close();}
});
test('two players can only read/write their own islands; switched cookies, revisions and anonymous requests cannot cross saves',async()=>{
 const f=fixture();try{
  const a=await owner(f),b=await member(f,'friend_a');
  const handlers=createIslandHandlers({getPrisma:()=>f.prisma,env:()=>env,session:f.session});
  const recordA=await (await handlers.GET(request('/api/island',undefined,a))).json(),recordB=await (await handlers.GET(request('/api/island',undefined,b))).json();
  assert.notEqual(recordA.accountId,recordB.accountId);assert.equal(recordA.state.wood,37);assert.equal(recordB.state.wood,0);
  const put=(data,cookie)=>new Request(request('/api/island',data,cookie),{method:'PUT'});
  const data={state:{...recordA.state,wood:42},revision:recordA.revision,accountId:recordA.accountId};
  assert.equal((await handlers.PUT(put(data,b))).status,409);
  assert.equal((await handlers.PUT(put({...data,islandId:'local-island',ownerId:recordA.accountId,accountId:recordB.accountId,revision:recordB.revision},b))).status,200);
  assert.equal((await (await handlers.GET(request('/api/island',undefined,a))).json()).state.wood,37,'body ownerId/islandId cannot redirect a write to the owner');
  assert.equal((await handlers.PUT(put(data,a))).status,200);assert.equal((await handlers.PUT(put(data,a))).status,409);
  let touched=0;const denied=createIslandHandlers({getPrisma:()=>{touched++;throw new Error('should not query saves');},env:()=>env,session:f.session});
  assert.equal((await denied.GET(request('/api/island'))).status,401);assert.equal((await denied.PUT(put(data))).status,401);assert.equal(touched,0);
 }finally{await f.close();}
});
test('only owner can manage invitations; disabled sessions fail immediately; origin and durable throttles protect expensive calls',async()=>{
 const f=fixture();try{
  const a=await owner(f),b=await member(f,'friend_a');
  assert.equal((await f.handlers.invitations(request('/api/invitations',{},b))).status,403);
  assert.equal((await f.handlers.login(request('/api/auth/login',{username:'island_owner',password},undefined,'https://evil.example'))).status,403);
  const created=await f.handlers.invitations(request('/api/invitations',{},a));assert.equal(created.status,200);const invitation=(await created.json()).invitation;assert.ok(invitation.url.startsWith(origin+'/join#'));
  const listed=await (await f.handlers.invitations(request('/api/invitations',undefined,a))).json();assert.ok(!JSON.stringify(listed).includes('token'));
  await f.prisma.user.update({where:{username:'friend_a'},data:{disabled:true}});
  assert.equal((await f.session(request('/api/island',undefined,b),env)).status,401);
  assert.equal((await f.handlers.login(request('/api/auth/login',{username:'friend_a',password}))).status,401);
  for(let i=0;i<3;i++)assert.ok(await f.store.limit('synthetic-key',3));assert.equal(await f.store.limit('synthetic-key',3),false);
  const again=createAccountStore(d1AccountDriver({prepare:sql=>({bind:(...args)=>({all:async()=>({results:f.db.prepare(sql).all(...args)})})})}),{secret:env.ISLAND_ACCOUNT_SECRET});
  assert.equal(await again.limit('synthetic-key',3),false,'another store instance cannot reset the database throttle');
  const chat=createParrotHandlers({env:()=>({...env,PARROT_LLM_MODEL:'test'}),session:f.session,fetchImpl:async()=>assert.fail('anonymous visitor must not call the model')});
  assert.equal((await chat.POST(request('/api/parrot/chat',{language:'zh',messages:[{role:'user',content:'hi'}]}))).status,401);
 }finally{await f.close();}
});

test('voice preferences follow role changes on the current session and stay separate for each account', async()=>{
  const f=fixture();
  try {
    const admin=await owner(f), friend=await member(f,'voice_friend');
    const config={...env,OLLAMA_MODEL:'mock',PARROT_VOICE_ENABLED:'1',ELEVENLABS_API_KEY:'test-only',ELEVENLABS_VOICE_ID:'test-only'};
    const api=createParrotHandlers({env:()=>config,session:f.session});
    const check=async cookie=>(await api.GET(request('/api/parrot/chat',undefined,cookie))).json();
    const adminKey=(await check(admin)).voiceKey;
    assert.ok(adminKey);
    assert.equal((await check(friend)).voiceKey,undefined);
    const {id}=await f.prisma.user.findUnique({where:{username:'voice_friend'}});
    const upgrade=new Request(request('/api/members',{id,role:'advanced'},admin),{method:'PATCH'});
    assert.equal((await f.handlers.members(upgrade)).status,200);
    const friendKey=(await check(friend)).voiceKey;
    assert.ok(friendKey);
    assert.notEqual(friendKey,adminKey);
    assert.equal((await check(admin)).voiceKey,adminKey);
    await f.prisma.user.update({where:{id},data:{disabled:true}});
    assert.equal((await api.GET(request('/api/parrot/chat',undefined,friend))).status,401);
  } finally {await f.close();}
});

test('only the administrator chooses invitation levels and promotes active members once, without touching islands',async()=>{
  const f=fixture();
  try {
    const admin=await owner(f);
    const invite=(cookie,role)=>f.handlers.invitations(request('/api/invitations',{role},cookie));
    const list=cookie=>f.handlers.members(request('/api/members',undefined,cookie));
    const promote=(cookie,id,role='advanced',source=origin)=>f.handlers.members(
      new Request(request('/api/members',{id,role},cookie,source),{method:'PATCH'}));
    assert.equal((await list()).status,401);
    for(const role of ['owner','admin','',null,['advanced']]) assert.equal((await invite(admin,role)).status,400);
    const created=await invite(admin,'advanced');
    const {invitation}=await created.json();
    assert.equal(invitation.role,'advanced');
    const token=new URL(invitation.url).hash.slice(1);
    assert.equal((await f.handlers.redeem(request('/api/invitations/redeem',{token,username:'vip',password,role:'owner'}))).status,200);
    const vip=cookieFrom(await f.handlers.login(request('/api/auth/login',{username:'vip',password})));
    const ordinary=await member(f,'ordinary');
    const {members}=await (await list(admin)).json();
    const adminId=members.find(m=>m.role==='owner').id;
    const target=members.find(m=>m.username==='ordinary');
    assert.equal(target.role,'member');
    assert.equal(members.find(m=>m.username==='vip').role,'advanced');
    assert.ok(members.every(m=>!m.ownEmail && !m.email && !m.password));
    const islands=await f.prisma.island.findMany({orderBy:{id:'asc'}});
    for(const cookie of [vip,ordinary]){
      assert.equal((await list(cookie)).status,403);
      assert.equal((await invite(cookie,'advanced')).status,403);
      assert.equal((await promote(cookie,target.id)).status,403);
    }
    assert.equal((await promote(admin,target.id,'advanced','https://untrusted.example')).status,403);
    assert.equal((await promote(admin,target.id,'owner')).status,400);
    assert.equal((await promote(admin,'bad-id')).status,400);
    assert.equal((await promote(admin,adminId)).status,409);
    await f.prisma.user.update({where:{id:target.id},data:{disabled:true}});
    assert.equal((await promote(admin,target.id)).status,409);
    await f.prisma.user.update({where:{id:target.id},data:{disabled:false}});
    assert.equal((await promote(admin,target.id)).status,200);
    assert.equal((await promote(admin,target.id)).status,409);
    assert.equal((await f.session(request('/api/island',undefined,ordinary),env)).user.role,'advanced');
    assert.equal((await list(ordinary)).status,403);
    assert.deepEqual(await f.prisma.island.findMany({orderBy:{id:'asc'}}),islands);
    await f.prisma.user.update({where:{id:adminId},data:{disabled:true}});
    assert.equal((await list(admin)).status,401);
    assert.equal((await promote(admin,target.id)).status,401);
  } finally { await f.close(); }
});

test('email accounts use invitations, never create passwords, and issue a single revocable session per code',async()=>{
  const sent=[];
  const f=fixture({deliverCode:async (to,otp)=>sent.push({to,otp})});
  const email='owner@example.test';
  const send=to=>f.handlers.sendCode(request('/api/auth/email-code',{email:to}));
  const login=(to,otp)=>f.handlers.login(request('/api/auth/login',{email:to,otp}));
  try {
    const owner=await f.store.bootstrap({username:'island_owner',email},{claimLegacy:true});
    const badOrigin=request('/api/auth/email-code',{email},undefined,'https://foreign.example');
    assert.equal((await f.handlers.sendCode(badOrigin)).status,403);
    assert.equal((await send('unknown@example.test')).status,200);
    assert.equal((await send('user@island.invalid')).status,400);
    assert.equal(sent.length,0);
    assert.equal((await f.prisma.user.count()),1);
    const response=await send(' OWNER@example.test ');
    assert.equal(response.status,200);
    assert.deepEqual(await response.json(),{ok:true});
    assert.equal(sent[0].to,email);
    assert.match(sent[0].otp,/^\d{6}$/);
    const record=await f.prisma.verification.findFirst();
    assert.match(record.value,/^[0-9a-f]{64}:0$/);
    assert.ok(Math.abs(record.expiresAt.getTime()-Date.now()-600000)<10000);
    assert.equal((await send(email)).status,429);
    const signedIn=await login(email,sent[0].otp);
    assert.equal(signedIn.status,200);
    assert.deepEqual(await signedIn.json(),{ok:true});
    assert.match(signedIn.headers.get('set-cookie'),/HttpOnly/i);
    const cookie=cookieFrom(signedIn);
    const auth=await f.session(request('/api/island',undefined,cookie),env);
    assert.equal(auth.user.id,owner.id);
    assert.equal(auth.user.role,'owner');
    assert.equal((await login(email,sent[0].otp)).status,401);
    assert.equal((await f.handlers.login(request('/api/auth/login',{username:'island_owner',password}))).status,401);
    const invite=await f.store.invite(owner.id);
    const member='guest@example.test';
    const redeem=address=>f.handlers.redeem(request('/api/invitations/redeem',{username:'friend',token:invite.token,email:address,role:'owner'}));
    assert.equal((await redeem(email)).status,400);
    assert.equal((await redeem(member)).status,200);
    assert.equal((await redeem('another@example.test')).status,400);
    assert.equal(await f.prisma.account.count(),0);
    assert.equal(await f.prisma.island.count(),2);
    assert.equal((await send(member)).status,200);
    const guest=await login(member,sent[1].otp);
    const other=await f.session(request('/api/island',undefined,cookieFrom(guest)),env);
    assert.equal(other.user.role,'member');
    assert.notEqual(other.user.id,owner.id);
    const listed=await f.store.members(owner.id);
    assert.equal(listed.find(m=>m.id===owner.id).ownEmail,email);
    assert.equal(listed.find(m=>m.id===other.user.id).ownEmail,null);
    assert.deepEqual(await f.store.members(other.user.id),[]);
    assert.equal((await f.handlers.invitations(request('/api/invitations',undefined,cookieFrom(guest)))).status,403);
    await f.handlers.logout(request('/api/auth/logout',{},cookie));
    assert.equal((await f.session(request('/api/island',undefined,cookie),env)).ok,false);
  } finally {await f.close();}
});

test('email codes expire, lock after five errors and respect hourly, cooldown and disabled-account limits',async()=>{
  let stamp=Date.now();
  const sent=[],email='member@example.test';
  const f=fixture({now:()=>stamp,deliverCode:async (_,otp)=>sent.push(otp)});
  const send=()=>f.handlers.sendCode(request('/api/auth/email-code',{email}));
  const login=otp=>f.handlers.login(request('/api/auth/login',{email,otp}));
  try {
    await f.store.bootstrap({username:'island_owner',email});
    await send();
    const wrong=sent[0]==='000000'?'111111':'000000';
    for(let i=0;i<5;i++)assert.equal((await login(wrong)).status,401);
    assert.equal((await login(sent[0])).status,401);
    stamp+=61000;
    await send();
    await f.prisma.verification.updateMany({data:{expiresAt:new Date(0)}});
    assert.equal((await login(sent[1])).status,401);
    for(let i=0;i<3;i++){stamp+=61000;assert.equal((await send()).status,200);}
    stamp+=61000;
    assert.equal((await send()).status,429);
    assert.equal(sent.length,5);
    await f.prisma.user.update({where:{email},data:{disabled:true}});
    assert.equal((await login(sent[4])).status,401);
    stamp+=3600000;
    assert.equal((await send()).status,200);
    assert.equal(sent.length,5);
    assert.equal(await f.prisma.session.count(),0);
  } finally {await f.close();}
});
