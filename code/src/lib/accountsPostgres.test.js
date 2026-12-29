import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
import {verifyPassword} from 'better-auth/crypto';
import {createAccountStore} from './accountStore.js';

const sql=statement=>{let i=0;return statement.replaceAll('?',()=>'$'+(++i));};
test('PostgreSQL engine accepts additive migrations, ownership bootstrap, invite transactions and durable throttles',async()=>{
 const db=await PGlite.create();
 try{
  await db.exec(readFileSync(new URL('../../prisma/postgresql/migrations/20261115000000_initial/migration.sql',import.meta.url),'utf8'));
  await db.query('INSERT INTO "Island" (id,name,wood,"resourceState",buildings,"updatedAt",revision) VALUES ($1,$2,31,\'[]\',\'[]\',CURRENT_TIMESTAMP,7)',['local-island','Original PG island']);
  const previous=(await db.query('SELECT * FROM "Island"')).rows[0];
  await db.exec(readFileSync(new URL('../../prisma/postgresql/migrations/20261129000000_personal_accounts/migration.sql',import.meta.url),'utf8'));
  const driver={query:async(text,args=[])=>(await db.query(sql(text),args)).rows,batch:commands=>db.transaction(async tx=>{const result=[];for(const c of commands)result.push((await tx.query(sql(c.sql),c.args)).rows);return result;})};
  const store=createAccountStore(driver,{dialect:'postgresql',secret:'synthetic-pg-account-secret-at-least32'});
  const password='synthetic-pg-password';
  const owner=await store.bootstrap({username:'island_owner',password},{claimLegacy:true});
  const after=(await db.query('SELECT * FROM "Island" WHERE id=\'local-island\'')).rows[0];
  const {ownerId,...preserved}=after;assert.equal(ownerId,owner.id);assert.deepEqual(preserved,previous);
  const hash=(await db.query('SELECT password FROM "Account"')).rows[0].password;assert.ok(await verifyPassword({hash,password}));
  await db.query(`INSERT INTO "Invitation" (id,"tokenHash","createdBy","expiresAtMs") VALUES ('legacy','old',$1,1)`,[owner.id]);
  await db.exec(readFileSync(new URL('../../prisma/postgresql/migrations/20261225000000_invitation_role/migration.sql',import.meta.url),'utf8'));
  assert.equal((await store.list(owner.id))[0].role,'member');
  await assert.rejects(db.exec(`UPDATE "Invitation" SET role='owner'`));
  const invitation=await store.invite(owner.id);
  await assert.rejects(store.redeem({token:invitation.token,username:'island_owner',password}));
  const user=await store.redeem({token:invitation.token,username:'friend_a',password,role:'owner'});assert.equal(user.role,'member');
  await assert.rejects(store.redeem({token:invitation.token,username:'friend_b',password}));
  assert.equal((await db.query('SELECT count(*)::int AS n FROM "User"')).rows[0].n,2);
  assert.equal((await db.query('SELECT count(*)::int AS n FROM "Island"')).rows[0].n,2);
  const advanced=await store.invite(owner.id,'advanced');
  const guest=await store.redeem({token:advanced.token,username:'friend_b',password,role:'member'});
  assert.equal(guest.role,'advanced');
  assert.equal(await store.promote(guest.id,user.id),undefined);
  assert.deepEqual(await store.promote(owner.id,user.id),{id:user.id,role:'advanced'});
  assert.equal(await store.promote(owner.id,user.id),undefined);
  assert.equal((await store.members(owner.id)).filter(m=>m.role==='advanced').length,2);
  assert.ok(await store.limit('test-global',1));assert.equal(await store.limit('test-global',1),false);
  const otherStore=createAccountStore(driver,{dialect:'postgresql',secret:'a-different-test-account-secret-0123456789'});
  const claims=await Promise.all([store,otherStore].map(s=>s.reserveVoiceCharacters(6,10)));
  assert.equal(claims.filter(Boolean).length,1);
  assert.equal(await otherStore.reserveVoiceCharacters(4,10),true);
  assert.equal(await store.reserveVoiceCharacters(1,10),false);
  await assert.rejects(store.bootstrap({username:'second_owner',password}));
 }finally{await db.close();}
});
