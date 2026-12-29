import {isPlayerRole} from './authMode.js';
import {loginEmail} from './emailCode.js';
import {createHash,createHmac,randomBytes} from 'node:crypto';
import {hashPassword} from 'better-auth/crypto';
import {createIslandState} from '../game/islandState.js';

const id=()=>randomBytes(16).toString('hex');
const digest=value=>createHash('sha256').update(value).digest('hex');
const boolean=(value,dialect)=>dialect==='postgresql'?value:Number(value);
export function accountInput(input,login='password') {
  const username=typeof input?.username==='string'?input.username.trim().toLowerCase():'';
  const name=typeof input?.name==='string'?input.name.trim():username;
  if(!/^[a-z0-9_\.]{3,30}$/.test(username)||!name||name.length>40||/[\x00-\x1f]/.test(name))throw new Error('invalidAccount');
  if(login==='email'){
    const email=loginEmail(input.email);
    if(!email)throw new Error('invalidAccount');
    return {username,name,email};
  }
  if(typeof input.password!=='string'||input.password.length<12||input.password.length>128||input.password.includes('\0'))throw new Error('invalidAccount');
  return {username,name,password:input.password};
}
export function createAccountStore(driver,{dialect='sqlite',secret,now=Date.now,login='password'}={}) {
  const time=()=>new Date(now()).toISOString().replace('Z','+00:00');
  const date=dialect==='postgresql'?'CAST(? AS TIMESTAMP)':'?';
  const lock={sql:'UPDATE "AuthSetup" SET "creatorId"="creatorId" WHERE id=\'owner-bootstrap\' RETURNING id',args:[]};
  const statement=(sql,args=[])=>({sql,args});
  function credentials(user,password,roleSource,args) {
    const stamp=time();
    return [
      statement(`INSERT INTO "User" (id,name,email,"username","displayUsername","emailVerified",role,disabled,"createdAt","updatedAt")
        SELECT ?,?,?,?,?,?,grant_source.role,?,${date},${date} FROM (${roleSource}) AS grant_source RETURNING id,role`,[user.id,user.name,user.email ?? user.id+'@island.invalid',user.username,user.username,boolean(false,dialect),boolean(false,dialect),stamp,stamp,...args]),
      ...(password ? [statement(`INSERT INTO "Account" (id,"accountId","providerId","userId",password,"createdAt","updatedAt") SELECT ?,?,'credential',?,?,${date},${date} WHERE EXISTS (SELECT 1 FROM "User" WHERE id=?) RETURNING id`,[id(),user.id,user.id,password,stamp,stamp,user.id])] : []),
    ];
  }
  function island(userId) {
    const s=createIslandState();
    return statement(`INSERT INTO "Island" (id,"ownerId",name,wood,stone,"playerX","playerZ","resourceState",buildings,catches,pond,revision,"updatedAt") SELECT ?,?,?,?,?,?,?,${dialect==='postgresql'?'CAST(? AS JSONB),CAST(? AS JSONB),CAST(? AS JSONB),CAST(? AS JSONB)':'?,?,?,?'},0,${date} WHERE EXISTS (SELECT 1 FROM "User" WHERE id=?) AND NOT EXISTS (SELECT 1 FROM "Island" WHERE "ownerId"=?) RETURNING id`,[id(),userId,s.name,s.wood,s.stone,s.player.x,s.player.z,JSON.stringify(s.resources),'[]',JSON.stringify(s.catches),JSON.stringify(s.pond),time(),userId,userId]);
  }
  return {
    // A reservation expires 31 days after use, independent of account and billing dates.
    // The regular limit() cleanup removes expired rows. Store no user ID or reply text.
    async reserveVoiceCharacters(characters, budget) {
      if (!Number.isSafeInteger(characters) || characters <= 0 ||
          !Number.isSafeInteger(budget) || characters > budget) return false;
      const stamp = now();
      const expires = stamp + 31 * 86400000;
      // Serialize the sum and reservation across workers. PostgreSQL locks the same
      // row until the batch commits, and D1 executes the batch in one transaction.
      const [, reserved] = await driver.batch([
        statement(`INSERT INTO "AuthAttempt" (id,count,"resetAtMs") VALUES ('voice-budget-lock',0,?)
          ON CONFLICT (id) DO UPDATE SET "resetAtMs"=excluded."resetAtMs" RETURNING id`, [expires]),
        statement(`INSERT INTO "AuthAttempt" (id,count,"resetAtMs")
          SELECT ?,?,? WHERE (
            SELECT COALESCE(SUM(count),0) FROM "AuthAttempt"
            WHERE id LIKE 'voice-chars:%' AND "resetAtMs">?
          ) <= ? RETURNING id`, ['voice-chars:'+id(), characters, expires, stamp, budget-characters]),
      ]);
      return reserved.length === 1;
    },
    async limit(key,max=10,windowMs=60000) {
      if(!secret||secret.length<32)throw new Error('authUnavailable');
      const hashed=createHmac('sha256',secret).update(key).digest('hex'),stamp=now();
      await driver.query('DELETE FROM "AuthAttempt" WHERE "resetAtMs" < ?',[stamp-60000]);
      const rows=await driver.query('INSERT INTO "AuthAttempt" (id,count,"resetAtMs") VALUES (?,1,?) ON CONFLICT (id) DO UPDATE SET count=CASE WHEN "AuthAttempt"."resetAtMs"<=? THEN 1 ELSE "AuthAttempt".count+1 END,"resetAtMs"=CASE WHEN "AuthAttempt"."resetAtMs"<=? THEN ? ELSE "AuthAttempt"."resetAtMs" END RETURNING count',[hashed,stamp+windowMs,stamp,stamp,stamp+windowMs]);
      return rows[0].count<=max;
    },
    async bootstrap(input,{claimLegacy=false}={}) {
      const clean=accountInput(input,login),user={...clean,id:id()};
      const password=clean.email ? null : await hashPassword(clean.password);
      const commands=[statement('INSERT INTO "AuthSetup" (id,"creatorId") SELECT \'owner-bootstrap\',? WHERE NOT EXISTS (SELECT 1 FROM "User" WHERE role=\'owner\') RETURNING id',[user.id]),...credentials(user,password,`SELECT 'owner' AS role FROM "AuthSetup" WHERE id='owner-bootstrap' AND "creatorId"=?`,[user.id])];
      if(claimLegacy)commands.push(statement('UPDATE "Island" SET "ownerId"=? WHERE id=\'local-island\' AND "ownerId" IS NULL AND EXISTS (SELECT 1 FROM "User" WHERE id=?) RETURNING id',[user.id,user.id]));
      commands.push(island(user.id));
      const result=await driver.batch(commands);
      if(!result[1]?.length)throw new Error('ownerAlreadyExists');
      return {id:user.id,username:user.username,role:'owner'};
    },
    async redeem(input) {
      const clean=accountInput(input,login);
      if(typeof input.token!=='string'||! /^[\w-]{43}$/.test(input.token))throw new Error('invalidInvite');
      const user={...clean,id:id()},password=clean.email ? null : await hashPassword(clean.password),stamp=now();
      const result=await driver.batch([lock,
        statement('UPDATE "Invitation" SET "usedBy"=?,"usedAtMs"=? WHERE "tokenHash"=? AND "usedBy" IS NULL AND revoked=? AND "expiresAtMs">? AND EXISTS (SELECT 1 FROM "User" WHERE id="Invitation"."createdBy" AND role=\'owner\' AND disabled=?) AND (SELECT count(*) FROM "User" WHERE username IS NOT NULL)<30 RETURNING id',[user.id,stamp,digest(input.token),boolean(false,dialect),stamp,boolean(false,dialect)]),
        // The redeemed invitation is the sole source of the new player's role.
        ...credentials(user,password,`SELECT role FROM "Invitation" WHERE "tokenHash"=? AND "usedBy"=? AND role IN ('member','advanced')`,[digest(input.token),user.id]),island(user.id),
      ]);
      if(!result[2]?.length)throw new Error('invalidInvite');
      return {id:user.id,username:user.username,role:result[2][0].role};
    },
    async invite(actorId,role='member') {
      if(!isPlayerRole(role))throw new Error('invalidRole');
      const token=randomBytes(32).toString('base64url'),inviteId=id(),expires=now()+7*86400000;
      const result=await driver.batch([lock,statement('INSERT INTO "Invitation" (id,"tokenHash","createdBy",role,"expiresAtMs","createdAt",revoked) SELECT ?,?,?,?,?,'+date+',? WHERE EXISTS (SELECT 1 FROM "User" WHERE id=? AND role=\'owner\' AND disabled=?) AND (SELECT count(*) FROM "Invitation" WHERE "usedBy" IS NULL AND revoked=? AND "expiresAtMs">?)<20 RETURNING id',[inviteId,digest(token),actorId,role,expires,time(),boolean(false,dialect),actorId,boolean(false,dialect),boolean(false,dialect),now()])]);
      if(!result[1]?.length)throw new Error('inviteUnavailable');
      return {id:inviteId,token,role,expiresAtMs:expires};
    },
    async list(actorId) {
      return driver.query('SELECT id,role,"expiresAtMs",revoked,"usedAtMs" FROM "Invitation" WHERE "createdBy"=? ORDER BY "createdAt" DESC LIMIT 50',[actorId]);
    },
    async members(actorId) {
      return driver.query(`SELECT id,username,name,role,disabled,
          CASE WHEN id=? AND "emailVerified" THEN email END AS "ownEmail" FROM "User"
        WHERE username IS NOT NULL AND role IN ('member','advanced','owner')
          AND EXISTS (SELECT 1 FROM "User" AS admin WHERE admin.id=? AND admin.role='owner' AND admin.disabled=?)
        ORDER BY CASE WHEN role='owner' THEN 0 ELSE 1 END, username`,[actorId,actorId,boolean(false,dialect)]);
    },
    async promote(actorId,memberId) {
      const enabled=boolean(false,dialect);
      // Check both accounts in the same conditional write, including on concurrent requests.
      const [member]=await driver.query(`UPDATE "User" SET role='advanced',"updatedAt"=${date}
        WHERE id=? AND username IS NOT NULL AND role='member' AND disabled=?
          AND EXISTS (SELECT 1 FROM "User" AS admin WHERE admin.id=? AND admin.role='owner' AND admin.disabled=?)
        RETURNING id,role`,[time(),memberId,enabled,actorId,enabled]);
      return member;
    },
    async revoke(actorId,inviteId) {
      await driver.query('UPDATE "Invitation" SET revoked=? WHERE id=? AND "createdBy"=? RETURNING id',[boolean(true,dialect),inviteId,actorId]);
    },
  };
}
