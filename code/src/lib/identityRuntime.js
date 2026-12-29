import 'server-only';
import {getCloudflareContext} from '@opennextjs/cloudflare';
import {getPrisma} from './prisma.js';
import {databaseProvider} from './databaseConfig.js';
import {requestOrigin} from './requestAccess.js';
import {checkLocalRequest} from './localRequest.js';
import {createIdentity} from './identity.js';
import {createAccountStore} from './accountStore.js';
import {d1AccountDriver,postgresAccountDriver} from './accountDriver.js';
import {accountLogin} from './authMode.js';
import {loginMailer} from './emailCode.js';

export function accountRuntime(request,env=process.env) {
  const origin=requestOrigin(request,env);
  if(!origin||(!origin.startsWith('https:')&&!checkLocalRequest(request)))throw new Error('secureConnectionRequired');
  const secret=env.ISLAND_ACCOUNT_SECRET;
  if(!secret||secret.length<32)throw new Error('authUnavailable');
  const prisma=getPrisma(),provider=databaseProvider(env);
  const driver=provider==='postgresql'?postgresAccountDriver(prisma):d1AccountDriver(getCloudflareContext().env.DB);
  const login=accountLogin(env);
  const deliverCode=login==='email' ? loginMailer(env,origin) : undefined;
  const dialect=provider==='postgresql'?'postgresql':'sqlite';
  return {prisma,identity:createIdentity({prisma,provider:dialect,origin,secret,deliverCode}),store:createAccountStore(driver,{dialect,secret,login})};
}
