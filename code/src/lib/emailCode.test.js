import test from 'node:test';
import assert from 'node:assert/strict';
import { loginEmail, loginMailer } from './emailCode.js';
import { accountLogin } from './authMode.js';

test('email login is opt-in and rejects synthetic legacy aliases and malformed addresses',()=>{
  assert.equal(accountLogin({}),'password');
  assert.throws(()=>accountLogin({ISLAND_ACCOUNT_LOGIN:'unknown'}));
  assert.equal(loginEmail('  Player+one@Example.COM '),'player+one@example.com');
  for(const email of [null, {}, 'player', 'owner@island.invalid','a..b@example.org','one@example.com\nBcc:two@example.com']){
    assert.equal(loginEmail(email),null);
  }
});

test('mail delivery uses the configured sender and never exposes the provider response or local inbox publicly',async()=>{
  const origin='https://island.example';
  const settings={RESEND_API_KEY:'test',RESEND_FROM_EMAIL:'island@example.test',ISLAND_OWNER_EMAIL:'private@example.test'};
  assert.throws(()=>loginMailer({},origin));
  assert.throws(()=>loginMailer({ISLAND_PREVIEW_INBOX:'/tmp/test'},origin));
  assert.throws(()=>loginMailer({...settings,ISLAND_PREVIEW_INBOX:'/tmp/test'},'http://127.0.0.1:3107'));
  let delivered;
  const mailer=loginMailer(settings,origin,async(url,options)=>{
    assert.equal(url,'https://api.resend.com/emails');
    assert.equal(options.redirect,'error');
    assert.equal(options.headers.Authorization,'Bearer test');
    delivered=JSON.parse(options.body);
    return new Response('provider payload');
  });
  assert.equal(await mailer('player@example.test','012345'),undefined);
  assert.deepEqual(delivered.to,['player@example.test']);
  assert.equal(delivered.from,settings.RESEND_FROM_EMAIL);
  assert.equal('reply_to' in delivered,false);
  assert.ok(!JSON.stringify(delivered).includes(settings.ISLAND_OWNER_EMAIL));
  assert.match(delivered.text,/012345/);
  assert.match(delivered.text,/分钟/);
  assert.match(delivered.text,/minutes/);
  const fail=loginMailer(settings,origin,async()=>new Response('private provider response',{status:401}));
  await assert.rejects(fail('player@example.test','123456'),/^Error: deliveryFailed$/);
});

test('Reply-To routes replies without sending anyone else a copy of the sign-in code', async () => {
  const origin = 'https://island.example';
  const env = { RESEND_API_KEY:'test', RESEND_FROM_EMAIL:'Island <island@example.test>', RESEND_REPLY_TO:'host@example.test' };
  const mailer = loginMailer(env, origin, async (_, options) => {
    const message = JSON.parse(options.body);
    assert.equal(message.from, env.RESEND_FROM_EMAIL);
    assert.equal(message.reply_to, env.RESEND_REPLY_TO);
    assert.deepEqual(message.to, ['guest@example.test']);
    assert.equal(message.cc, undefined);
    assert.equal(message.bcc, undefined);
    return new Response('{}');
  });
  await mailer('guest@example.test','012345');
  for (const invalid of ['invalid', 'a@example.test, b@example.test', 'a@example.test\r\nBcc:other@example.test']) {
    assert.throws(() => loginMailer({...env, RESEND_REPLY_TO:invalid}, origin), /authUnavailable/);
  }
});
