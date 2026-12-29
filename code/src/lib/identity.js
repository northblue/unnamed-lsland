import {accountCookiePrefix} from './authMode.js';
import {betterAuth} from 'better-auth/minimal';
import {prismaAdapter} from '@better-auth/prisma-adapter';
import {username} from 'better-auth/plugins/username';
import {emailOTP} from 'better-auth/plugins/email-otp';
import {createHmac} from 'node:crypto';

// Only server APIs call this instance. No catch-all Better Auth HTTP route is exposed:
// public sign-up, role changes, email resets and unused plugin endpoints stay unavailable.
export function createIdentity({prisma,provider='sqlite',origin,secret,database,builder=betterAuth,deliverCode}) {
  if(typeof secret!=='string'||secret.length<32)throw new Error('authUnavailable');
  const login = deliverCode ? emailOTP({
    otpLength:6, expiresIn:600, allowedAttempts:5, disableSignUp:true,
    storeOTP:{hash:async otp=>createHmac('sha256',secret).update('island:login:'+otp).digest('hex')},
    async sendVerificationOTP({email,otp,type}) {
      if(type!=='sign-in')throw new Error('invalidRequest');
      await deliverCode(email,otp);
    },
  }) : username({minUsernameLength:3,maxUsernameLength:30,immutableUsername:true});
  return builder({
    secret,baseURL:origin,basePath:'/api/identity',
    database:database || prismaAdapter(prisma,{provider,transaction:provider==='postgresql'}),
    trustedOrigins:[origin],
    emailAndPassword:{enabled:!deliverCode,disableSignUp:true,minPasswordLength:12,maxPasswordLength:128},
    user:{additionalFields:{role:{type:'string',defaultValue:'member',input:false},disabled:{type:'boolean',defaultValue:false,input:false}}},
    session:{expiresIn:7*86400,updateAge:86400,cookieCache:{enabled:false}},
    advanced:{cookiePrefix:accountCookiePrefix(deliverCode?'email':'password'),useSecureCookies:origin.startsWith('https:'),defaultCookieAttributes:{httpOnly:true,sameSite:'lax',path:'/'},disableCSRFCheck:false},
    // Durable application throttles run before password hashing / sign-in.
    rateLimit:{enabled:false},
    plugins:[login],
    logger:{disabled:true},telemetry:{enabled:false},
  });
}
