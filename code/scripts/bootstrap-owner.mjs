import {accountLogin} from '../src/lib/authMode.js';
import {config as loadEnv} from 'dotenv';
import {parseArgs} from 'node:util';
import {existsSync} from 'node:fs';
import {createAccountStore} from '../src/lib/accountStore.js';
import {postgresAccountDriver} from '../src/lib/accountDriver.js';
import {postgresOptions} from '../src/lib/databaseConfig.js';
loadEnv({path:'.env.local',quiet:true});loadEnv({quiet:true});
let close=async()=>{};
try{
  const {values}=parseArgs({options:{username:{type:'string'},sqlite:{type:'string'},'claim-legacy':{type:'boolean',default:false}}});
  let driver,dialect='postgresql';
  if(values.sqlite){
    // The file must be explicitly selected and migrated. Never create an empty replacement save.
    if(!existsSync(values.sqlite))throw new Error('missingDatabase');
    const {DatabaseSync}=await import('node:sqlite');const db=new DatabaseSync(values.sqlite);db.exec('PRAGMA foreign_keys=ON');close=async()=>db.close();dialect='sqlite';
    driver={query:async(sql,args=[])=>db.prepare(sql).all(...args),batch:async commands=>{db.exec('BEGIN IMMEDIATE');try{const result=commands.map(({sql,args})=>db.prepare(sql).all(...args));db.exec('COMMIT');return result;}catch(e){db.exec('ROLLBACK');throw e;}}};
  }else{
    if(process.env.ISLAND_DATABASE_PROVIDER!=='postgresql')throw new Error('selectDatabaseExplicitly');
    const {PrismaClient}=await import('../src/generated/postgresql/index.js');const {PrismaPg}=await import('@prisma/adapter-pg');
    const prisma=new PrismaClient({adapter:new PrismaPg(postgresOptions())});close=()=>prisma.$disconnect();driver=postgresAccountDriver(prisma);
  }
  if(!process.env.ISLAND_ACCOUNT_SECRET||process.env.ISLAND_ACCOUNT_SECRET.length<32)throw new Error('missingSecret');
  const legacy=await driver.query('SELECT "ownerId" FROM "Island" WHERE id=\'local-island\'');
  if(legacy.length&&(!values['claim-legacy']||legacy[0].ownerId))throw new Error('legacyClaimRequired');
  const login=accountLogin();
  const store=createAccountStore(driver,{dialect,secret:process.env.ISLAND_ACCOUNT_SECRET,login});
  const user=await store.bootstrap({username:values.username,name:values.username,email:process.env.ISLAND_OWNER_EMAIL,password:process.env.ISLAND_OWNER_PASSWORD},{claimLegacy:values['claim-legacy']});
  console.log(`Owner ready: ${user.username}. Legacy state and revision preserved. No password printed.`);
}catch(error){
  console.error('Owner setup failed. Check the explicit database selection, applied account migration, --claim-legacy, username, ISLAND_ACCOUNT_SECRET and ISLAND_OWNER_EMAIL (email mode) or private ISLAND_OWNER_PASSWORD. Existing owners cannot be replaced.');
  process.exitCode=1;
}finally{await close();}
