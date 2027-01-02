// Run only against preview-accounts.mjs's synthetic local database.
import assert from 'node:assert/strict';
import {readChatResponse} from '../src/components/readParrotReply.js';
import {loginDestination} from '../src/lib/islandViews.js';
import {readFileSync} from 'node:fs';
const inbox=process.argv.find(v=>v.startsWith('--inbox='))?.slice(8);
const checkChat = process.argv.includes('--chat');
const port=Number(process.argv.find(v=>v.startsWith('--port='))?.slice(7)??3100);
assert.ok(Number.isInteger(port)&&port>1023&&port<=65535);
const base='http://127.0.0.1:'+port,password='synthetic-preview-password-2026';
const lagoon='/?view=lagoon';
async function call(path,{method='GET',body,cookie,origin=base}={}){
 const r=await fetch(base+path,{method,redirect:'manual',headers:{Origin:origin,...(body?{'Content-Type':'application/json'}:{}),...(cookie?{Cookie:cookie}:{})},...(body?{body:JSON.stringify(body)}:{})});
 const cookieValue=r.headers.getSetCookie().map(c=>c.split(';')[0]).join('; ');
 return {status:r.status,cookie:cookieValue,json:r.headers.get('content-type')?.includes('application/json')?await r.json():null};
}
async function signIn(username,email){
 if(!inbox)return call('/api/auth/login',{method:'POST',body:{username,password}});
 const config=await call('/api/auth/session');
 assert.equal(config.json.login,'email');
 const sent=await call('/api/auth/email-code',{method:'POST',body:{email}});
 assert.equal(sent.status,200);
 assert.deepEqual(sent.json,{ok:true});
 const [recipient,otp]=readFileSync(inbox,'utf8').trim().split('\n');
 assert.ok(recipient===email&&/^\d{6}$/.test(otp));
 const signedIn=await call('/api/auth/login',{method:'POST',body:{email,otp}});
 assert.equal(signedIn.status,200,JSON.stringify(signedIn.json));
 assert.equal((await call('/api/auth/login',{method:'POST',body:{email,otp}})).status,401);
 return signedIn;
}
async function checkIslandPage(path, cookie) {
  const page = await fetch(base + path, {redirect:'manual', headers:cookie ? {Cookie:cookie} : {}});
  assert.equal(page.status, 200, path);
  // Check the rendered game shell, not just a 200 from a fallback or sign-in page.
  const html = await page.text();
  const shell = html.match(/<main\b[^>]*>/)?.[0];
  assert.ok(shell, path);
  const demo = path === '/demo' || path === '/demo/lagoon';
  assert.ok(shell.includes(`data-demo="${demo}"`), path);
  assert.ok(shell.includes('data-mode="loading"'), path);
  if (demo) {
    assert.match(html, /公开试玩/);
    assert.doesNotMatch(html, /管理岛屿/);
  } else {
    assert.match(page.headers.get('cache-control') || '', /no-store/);
  }
}
async function checkPersonalLagoon(cookie, before) {
  await checkIslandPage('/', cookie);
  await checkIslandPage(lagoon, cookie);
  const after = await call('/api/island', {cookie});
  assert.equal(after.status, 200);
  assert.deepEqual(after.json, before, 'Three islands must retain the personal save and revision');
}
const chatPath = '/api/parrot/chat';
const chatCases = [
  ['zh', '我想钓鱼，走到海边后怎么做？', 'fishing'],
  ['en', 'Where do I get diving gear and how do I start diving?', 'diving'],
];
async function checkChatDenied(cookie) {
  const body = {language:'zh', messages:[{role:'user', content:chatCases[0][1]}]};
  for (const [path, options] of [
    [chatPath, {cookie}], [chatPath, {method:'POST', cookie, body}],
    ['/api/parrot/speech', {method:'POST', cookie, body:{}}],
  ]) {
    const result = await call(path, options);
    assert.equal(result.status, 401);
    assert.equal(result.json.error, 'authenticationRequired');
  }
}
async function checkBilingualChat(cookie, before) {
  const status = await call(chatPath, {cookie});
  assert.equal(status.status, 200);
  assert.equal(status.json.ready, true, 'Start the temporary preview with --chat');
  const messages = [];
  const {wood, stone} = before.state;
  for (const [language, content, topic] of chatCases) {
    messages.push({role:'user', content});
    const start = Date.now();
    const result = await fetch(base+chatPath,{
      method:'POST', headers:{Origin:base,Cookie:cookie,'Content-Type':'application/json',Accept:'application/x-ndjson'},
      body: JSON.stringify({language, messages, context:{wood,stone}}),
    });
    assert.equal(result.status,200);
    assert.match(result.headers.get('content-type'),/application\/x-ndjson/);
    let first, partial;
    const {reply, sources, speech} = await readChatResponse(result, text => {
      if (text.trim()) first ??= Date.now() - start;
      partial = text;
    });
    assert.equal(partial?.trim(),reply);
    assert.equal(speech,undefined,'Temporary preview must not enable a paid speech provider');
    assert.ok(typeof reply === 'string' && reply.trim());
    assert.match(reply, language === 'zh' ? /\p{Script=Han}/u : /[a-z]{3}/i);
    assert.ok(sources?.some(s => s.id === topic), 'Expected a reference to ' + topic);
    console.log('PASS:', language, topic, {firstMs:first, totalMs:Date.now()-start});
    messages.push({role:'assistant', content:reply});
  }
  assert.deepEqual((await call('/api/island', {cookie})).json, before, 'Chat must not change the save');
}
const staleCookie = (inbox ? 'island-email' : 'island-identity') + '.session_token=expired-test';
const stale = await call('/api/island', { cookie: staleCookie });
assert.equal(stale.status, 401);
assert.equal(stale.json.error, 'authenticationRequired');
const unauthenticated = await call('/api/auth/session', { cookie: staleCookie });
assert.equal(unauthenticated.json.authenticated, false);
assert.equal(unauthenticated.json.previewInbox, inbox ? 'temporary' : undefined);
await checkChatDenied();
await checkChatDenied(staleCookie);
for (const path of ['/', '/members', lagoon]) {
  const page = await fetch(base + path, { redirect: 'manual' });
  assert.equal(page.status, 307);
  const login = new URL(page.headers.get('location'), base);
  assert.equal(login.origin, base);
  assert.equal(login.pathname, '/login');
  const next = login.searchParams.get('next');
  assert.equal(next, path === '/' ? null : path);
  assert.equal(loginDestination('accounts', next), path);
}
await checkIslandPage('/demo');
await checkIslandPage('/demo/lagoon');
const owner=await signIn('owner_preview','owner@example.test');assert.equal(owner.status,200,JSON.stringify(owner.json));assert.ok(owner.cookie);assert.deepEqual(owner.json,{ok:true});
assert.equal((await call('/members', { cookie: owner.cookie })).status, 200);
const session=await call('/api/auth/session',{cookie:owner.cookie});assert.equal(session.json.user.role,'owner');
assert.equal((await call('/api/island')).status,401);
assert.equal((await call('/api/identity/sign-up/email',{method:'POST',body:{email:'unused@example.invalid',password}})).status,404);
const invite=await call('/api/invitations',{method:'POST',cookie:owner.cookie});assert.equal(invite.status,200,JSON.stringify(invite.json));
assert.equal(invite.json.invitation.role,'member');
const token=new URL(invite.json.invitation.url).hash.slice(1),username='friend_'+Date.now().toString(36);
const friendEmail=username+'@example.test';
const joined=await call('/api/invitations/redeem',{method:'POST',body:{token,username,name:'HTTP friend',...(inbox?{email:friendEmail}:{password}),role:'owner'}});assert.equal(joined.status,200,JSON.stringify(joined.json));
assert.equal((await call('/api/invitations/redeem',{method:'POST',body:{token,username:username+'_2',...(inbox?{email:'duplicate@example.test'}:{password})}})).status,400);
const friend=await signIn(username,friendEmail);assert.equal(friend.status,200,JSON.stringify(friend.json));
assert.equal((await call('/api/invitations',{cookie:friend.cookie})).status,403);
const membersFor=cookie=>call('/api/members',{cookie});
const promote=(cookie,id,role='advanced')=>call('/api/members',{method:'PATCH',body:{id,role},cookie});
const roster=await membersFor(owner.cookie);
assert.equal(roster.status,200);
const target=roster.json.members.find(m=>m.username===username);
assert.equal(target.role,'member');
const b=await call('/api/island',{cookie:friend.cookie});
assert.equal(b.status,200);
assert.equal(b.json.accountId,target.id);
await checkPersonalLagoon(friend.cookie,b.json);
assert.equal((await membersFor(friend.cookie)).status,403);
assert.equal((await promote(friend.cookie,target.id)).status,403);
assert.equal((await promote(owner.cookie,target.id,'owner')).status,400);
assert.equal((await promote(owner.cookie,target.id)).status,200);
assert.equal((await promote(owner.cookie,target.id)).status,409);
assert.equal((await call('/api/auth/session',{cookie:friend.cookie})).json.user.role,'advanced');
await checkPersonalLagoon(friend.cookie,b.json);
assert.equal((await membersFor(friend.cookie)).status,403);
assert.equal((await call('/api/invitations',{method:'POST',body:{role:'member'},cookie:friend.cookie})).status,403);
const advanced=await call('/api/invitations',{method:'POST',body:{role:'advanced'},cookie:owner.cookie});
assert.equal(advanced.status,200);
const guestName=username+'_vip',guestMail=guestName+'@example.test';
const guestBody={username:guestName,token:new URL(advanced.json.invitation.url).hash.slice(1),role:'owner',...(inbox?{email:guestMail}:{password})};
assert.equal((await call('/api/invitations/redeem',{method:'POST',body:guestBody})).status,200);
const guest=await signIn(guestName,guestMail);
assert.equal((await call('/api/auth/session',{cookie:guest.cookie})).json.user.role,'advanced');
assert.equal((await promote(guest.cookie,target.id)).status,403);
assert.equal((await call('/api/auth/logout',{method:'POST',cookie:guest.cookie})).status,200);
const a=await call('/api/island',{cookie:owner.cookie});assert.equal(a.status,200);assert.notEqual(a.json.accountId,b.json.accountId);
if (checkChat) await checkBilingualChat(friend.cookie, b.json);
const changed={state:{...a.json.state,name:'HTTP Lagoon',wood:17},revision:a.json.revision,accountId:a.json.accountId};
assert.equal((await call('/api/island',{method:'PUT',body:changed})).status,401);
assert.equal((await call('/api/island',{method:'PUT',body:changed,cookie:friend.cookie})).status,409);
const saved=await call('/api/island',{method:'PUT',body:changed,cookie:owner.cookie});
assert.equal(saved.status,200);
assert.deepEqual(saved.json.state,changed.state);
await checkPersonalLagoon(owner.cookie,saved.json);
await checkIslandPage('/demo',owner.cookie);
await checkIslandPage('/demo/lagoon',owner.cookie);
assert.deepEqual((await call('/api/island',{cookie:owner.cookie})).json,saved.json);
assert.equal((await call('/api/island',{method:'PUT',body:changed,cookie:owner.cookie})).status,409);
assert.equal((await call('/api/island',{cookie:friend.cookie})).json.state.wood,0);
assert.equal((await call('/api/auth/login',{method:'POST',body:{username:'owner_preview',password},origin:'https://evil.example'})).status,403);
assert.equal((await call('/api/auth/logout',{method:'POST',cookie:friend.cookie})).status,200);
assert.equal((await call('/api/island',{cookie:friend.cookie})).status,401);
await checkChatDenied(friend.cookie);
console.log('PASS: Next.js HTTP + Prisma PostgreSQL + Better Auth, both invite levels, promotion, personal lagoon and demo isolation, separate saves, revisions, Origin and logout.');
