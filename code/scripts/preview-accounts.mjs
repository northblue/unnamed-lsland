// Local preview only. The default database is in memory. --local-owner keeps
// a separate test island under .wrangler and never replaces an existing owner.
// Never reads DATABASE_URL, copies a private save, or runs a NAS migration.
import {PGlite} from '@electric-sql/pglite';
import {PGLiteSocketServer} from '@electric-sql/pglite-socket';
import {readFileSync,mkdtempSync,mkdirSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {randomBytes} from 'node:crypto';
import {spawn} from 'node:child_process';
import {createAccountStore} from '../src/lib/accountStore.js';
import {loginEmail} from '../src/lib/emailCode.js';
import {PrismaClient} from '../src/generated/postgresql/index.js';
import {PrismaPg} from '@prisma/adapter-pg';
import {postgresAccountDriver} from '../src/lib/accountDriver.js';
import {createIdentity} from '../src/lib/identity.js';
const directory=process.argv[2]?.startsWith('--') ? '.' : process.argv[2] || '.';
const port = Number(process.argv.find(arg => arg.startsWith('--port='))?.slice(7) ?? '3100');
if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error('Invalid preview port');
const useEmail=process.argv.includes('--email');
const localOwner=process.argv.includes('--local-owner');
const ownerEmail=localOwner ? loginEmail(process.env.ISLAND_OWNER_EMAIL) : 'owner@example.test';
if(localOwner && (!useEmail || !ownerEmail))throw new Error('--local-owner requires --email and a valid ISLAND_OWNER_EMAIL');
if(useEmail && process.argv.includes('--probe'))throw new Error('The password probe requires a password preview');
const localDir=fileURLToPath(new URL('../.wrangler/island-members-local/',import.meta.url));
if(localOwner)mkdirSync(localDir,{recursive:true,mode:0o700});
// Keep the signing key paired with this local database. A fresh key on every
// restart makes still-valid sessions and unexpired sign-in codes unusable.
function localFile(path, initial) {
  try { writeFileSync(path, initial, {mode:0o600, flag:'wx'}); }
  catch (error) { if (error.code !== 'EEXIST') throw error; }
}
function previewSecret() {
  const key=randomBytes(32).toString('hex');
  if(!localOwner)return key;
  const file=join(localDir,'session.key');
  localFile(file,key);
  const saved=readFileSync(file,'utf8');
  if(!/^[a-f0-9]{64}$/.test(saved))throw new Error('Invalid local preview session key');
  return saved;
}
const inbox=useEmail ? join(localOwner ? localDir : mkdtempSync(join(tmpdir(),'island-preview-')), 'inbox.txt') : '';
if(inbox){
  localFile(inbox,'Local test inbox / 本机测试收件箱\n'+ownerEmail+'\n');
  console.log('Local preview mailbox:',inbox);
}
const chatEnabled = process.argv.includes('--chat');
const chatHost = chatEnabled ? process.env.PARROT_LLM_BASE_URL : undefined;
const chatModel = chatEnabled ? process.env.PARROT_LLM_MODEL : undefined;
const origin = `http://127.0.0.1:${port}`;
const db=await PGlite.create(localOwner ? join(localDir,'pgdata') : undefined);
if(!(await db.query(`SELECT to_regclass('public."User"') AS users`)).rows[0].users){
  await db.transaction(async tx=>{
    for(const name of ['20261115000000_initial','20261129000000_personal_accounts','20261225000000_invitation_role']){
      await tx.exec(readFileSync(new URL('../prisma/postgresql/migrations/'+name+'/migration.sql',import.meta.url),'utf8'));
    }
  });
}
const placeholder=text=>{let i=0;return text.replaceAll('?',()=>'$'+(++i));};
const driver={query:async(text,args=[])=>(await db.query(placeholder(text),args)).rows,batch:commands=>db.transaction(async tx=>{const out=[];for(const c of commands)out.push((await tx.query(placeholder(c.sql),c.args)).rows);return out;})};
const secret=previewSecret();
const login=useEmail?'email':'password';
const store=createAccountStore(driver,{dialect:'postgresql',secret,login});
const [existing]=await driver.query(`SELECT email,disabled FROM "User" WHERE role='owner'`);
if(existing){
  if(!localOwner || existing.disabled || existing.email!==ownerEmail)throw new Error('Local owner mismatch. Existing accounts were not changed.');
}else{
  const profile=localOwner ? {username:'island_owner',name:ownerEmail.split('@')[0].slice(0,40)} : {username:'owner_preview',name:'Preview owner'};
  await store.bootstrap({...profile,...(useEmail ? {email:ownerEmail} : {password:'synthetic-preview-password-2026'})});
}
const server=new PGLiteSocketServer({db,host:'127.0.0.1',port:0,maxConnections:5});await server.start();
const databaseUrl='postgresql://postgres@'+server.getServerConn()+'/postgres';
if(process.argv.includes('--probe')){
  const prisma=new PrismaClient({adapter:new PrismaPg({connectionString:databaseUrl,max:1})});
  try{
    console.log('Synthetic PostgreSQL users:',await prisma.user.count());
    const pgStore=createAccountStore(postgresAccountDriver(prisma),{dialect:'postgresql',secret});
    console.log('Synthetic PostgreSQL rate counter:',await pgStore.limit('probe'));
    const identity=createIdentity({prisma,provider:'postgresql',origin,secret});
    const r=await identity.api.signInUsername({headers:new Headers({Origin:origin}),body:{username:'owner_preview',password:'synthetic-preview-password-2026'},asResponse:true});
    console.log('Synthetic PostgreSQL sign-in status:',r.status);
    if(!r.ok)console.log('Synthetic sign-in error:',await r.text());
  }catch(e){console.error('Synthetic probe failure:',e);process.exitCode=1;}
  finally{await prisma.$disconnect();await server.stop();await db.close();}
  process.exit(process.exitCode||0);
}
const child = spawn(process.execPath, [
  new URL('../node_modules/next/dist/bin/next', import.meta.url).pathname,
  'start', '--hostname', '127.0.0.1', '--port', String(port),
], {
  cwd: directory,
  env: {
    ...process.env,
    NODE_ENV: 'production',
    ISLAND_DATABASE_PROVIDER: 'postgresql',
    DATABASE_URL: databaseUrl,
    ISLAND_AUTH_MODE: 'accounts',
    ISLAND_ACCOUNT_LOGIN: login,
    ISLAND_PREVIEW_INBOX: inbox,
    ISLAND_PREVIEW_LOCAL_OWNER: localOwner ? '1' : '',
    RESEND_API_KEY: '',
    RESEND_FROM_EMAIL: '',
    ISLAND_ACCOUNT_SECRET: secret,
    ISLAND_SHARED_PASSWORD: '',
    ISLAND_SESSION_SECRET: '',
    APP_ORIGIN: '',
    PUBLIC_ORIGIN: '',
    PARROT_VOICE_ENABLED: localOwner && chatEnabled ? process.env.PARROT_VOICE_ENABLED || '' : '',
    PARROT_LLM_PROVIDER: 'ollama',
    PARROT_LLM_BASE_URL: chatHost || 'http://127.0.0.1:11434',
    PARROT_LLM_MODEL: chatEnabled ? chatModel || 'qwen3:14b' : '',
    OLLAMA_MODEL: '',
    PARROT_RAG_ENABLED: chatEnabled ? '1' : '0',
    PARROT_RAG_STORE: 'bundled',
    PARROT_EMBED_BASE_URL: 'http://127.0.0.1:11434',
    PARROT_EMBED_MODEL: 'bge-m3:latest',
  },
  stdio: ['ignore', 'inherit', 'inherit'],
});
let closing=false;
async function close(){if(closing)return;closing=true;child.kill('SIGTERM');await server.stop();await db.close();}
process.on('SIGINT',()=>close().then(()=>process.exit(0)));process.on('SIGTERM',()=>close().then(()=>process.exit(0)));child.on('exit',()=>close());
