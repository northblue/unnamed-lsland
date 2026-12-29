import {authMode,accountLogin,isAccountRole,isPlayerRole} from './authMode.js';
import {loginEmail} from './emailCode.js';
import {checkIslandRequest,requestOrigin} from './requestAccess.js';
import {requestSession} from './requestSession.js';
import {loginBody} from './sharedAuth.js';
import {accountInput} from './accountStore.js';
const headers={'Cache-Control':'private, no-store'};
const error=(code,status)=>Response.json({error:code},{status,headers});
const ok=()=>Response.json({ok:true},{headers});

// Never forward Better Auth's token or user JSON to the browser.
function withCookies(response) {
  const result=ok();
  for(const cookie of response.headers.getSetCookie())result.headers.append('Set-Cookie',cookie);
  return result;
}
async function enabledEmail(ctx,email) {
  const user=await ctx.prisma.user.findUnique({where:{email},select:{disabled:true,role:true,username:true}});
  return user?.username && !user.disabled && isAccountRole(user.role);
}

export function createAccountHandlers({env=()=>process.env,runtime,session=requestSession}={}) {
  async function setup(request,write=true) {
    const config=env();
    if(!checkIslandRequest(request,write,config))return {denied:error('localOnly',403)};
    if(authMode(config)!=='accounts')return {denied:error('notFound',404)};
    const factory=runtime || (await import('./identityRuntime.js')).accountRuntime;
    return {...factory(request,config),config};
  }
  async function owner(request,write=false) {
    if(!checkIslandRequest(request,write,env()))return {denied:error('localOnly',403)};
    const auth=await session(request,env(),{runtime});
    if(!auth.ok)return {denied:error(auth.error,auth.status)};
    if(auth.user?.role!=='owner')return {denied:error('forbidden',403)};
    return {...await setup(request,write),auth};
  }
  async function safe(operation){try{return await operation();}catch(e){return error(e.message==='secureConnectionRequired'?e.message:'authUnavailable',503);}}
  return {
    sendCode:request=>safe(async()=>{
      const ctx=await setup(request);if(ctx.denied)return ctx.denied;
      if(accountLogin(ctx.config)!=='email')return error('notFound',404);
      let input;try{input=await loginBody(request);}catch{return error('invalidRequest',400);}
      const email=loginEmail(input?.email);
      if(!email)return error('invalidEmail',400);
      if(!await ctx.store.limit('mail:requests',30))return error('rateLimited',429);
      const ip=request.headers.get('cf-connecting-ip');
      if(ip && !await ctx.store.limit('mail:ip:'+ip,10))return error('rateLimited',429);
      if(!await ctx.store.limit('mail:cooldown:'+email,1) ||
         !await ctx.store.limit('mail:hour:'+email,5,3600000))return error('mailLimited',429);
      // Unknown and disabled addresses get the same response without sending mail.
      if(!await enabledEmail(ctx,email))return ok();
      if(!await ctx.store.limit('mail:total',60,3600000))return ok();
      const response=await ctx.identity.api.sendVerificationOTP({
        headers:request.headers,body:{email,type:'sign-in'},asResponse:true,
      });
      if(!response.ok)return error('authUnavailable',503);
      return ok();
    }),
    login:request=>safe(async()=>{
      const ctx=await setup(request);if(ctx.denied)return ctx.denied;
      if(!await ctx.store.limit('login:global',30))return error('rateLimited',429);
      let body;try{body=await loginBody(request);}catch{return error('invalidRequest',400);}
      if(accountLogin(ctx.config)==='email'){
        const email=loginEmail(body?.email),otp=body?.otp;
        if(!email||typeof otp!=='string'||!/^\d{6}$/.test(otp))return error('invalidCode',401);
        if(!await ctx.store.limit('login:email:'+email,8))return error('rateLimited',429);
        if(!await enabledEmail(ctx,email))return error('invalidCode',401);
        const response=await ctx.identity.api.signInEmailOTP({headers:request.headers,body:{email,otp},asResponse:true});
        if(response.status>=500)return error('authUnavailable',503);
        return response.ok ? withCookies(response) : error('invalidCode',401);
      }
      const username=typeof body.username==='string'?body.username.trim().toLowerCase():'';
      if(!await ctx.store.limit('login:user:'+username,8))return error('rateLimited',429);
      if(!/^[a-z0-9_.]{3,30}$/.test(username)||typeof body.password!=='string'||body.password.length<1||body.password.length>128)return error('invalidCredentials',401);
      // Disabled users cannot create new sessions; use the same error as a wrong password.
      const user=await ctx.prisma.user.findUnique({where:{username},select:{disabled:true}});
      if(user?.disabled)return error('invalidCredentials',401);
      const response=await ctx.identity.api.signInUsername({headers:request.headers,body:{username,password:body.password},asResponse:true});
      if(!response.ok)return error('invalidCredentials',401);
      return withCookies(response);
    }),
    logout:request=>safe(async()=>{
      const ctx=await setup(request);if(ctx.denied)return ctx.denied;
      const response=await ctx.identity.api.signOut({headers:request.headers,asResponse:true});
      if(!response.ok)return error('authUnavailable',503);
      return withCookies(response);
    }),
    redeem:request=>safe(async()=>{
      const ctx=await setup(request);if(ctx.denied)return ctx.denied;
      if(!await ctx.store.limit('redeem:global',10))return error('rateLimited',429);
      let input;try{input=await loginBody(request);accountInput(input,accountLogin(ctx.config));}catch{return error('invalidAccount',400);}
      try{await ctx.store.redeem(input);return Response.json({ok:true},{headers});}
      catch{return error('registrationFailed',400);}
    }),
    members:request=>safe(async()=>{
      const ctx=await owner(request,request.method!=='GET');if(ctx.denied)return ctx.denied;
      const actorId=ctx.auth.user.id;
      if(request.method==='GET')return Response.json({members:await ctx.store.members(actorId)},{headers});
      if(request.method!=='PATCH')return error('invalidRequest',405);
      if(!await ctx.store.limit('promote:'+actorId,10))return error('rateLimited',429);
      let body;try{body=await loginBody(request);}catch{return error('invalidRequest',400);}
      if(typeof body?.id!=='string'||!/^[a-f0-9]{32}$/.test(body.id)||body.role!=='advanced')return error('invalidRequest',400);
      const member=await ctx.store.promote(actorId,body.id);
      if(!member)return error('promotionUnavailable',409);
      return Response.json({member},{headers});
    }),
    invitations:request=>safe(async()=>{
      const ctx=await owner(request,request.method!=='GET');if(ctx.denied)return ctx.denied;
      if(request.method==='GET')return Response.json({invitations:await ctx.store.list(ctx.auth.user.id)},{headers});
      if(!await ctx.store.limit('invitations:'+ctx.auth.user.id,10))return error('rateLimited',429);
      if(request.method==='POST'){
        // Older clients sent an empty POST, which still grants ordinary membership.
        let body;try{body=await loginBody(request,{allowEmpty:true});}catch{return error('invalidRequest',400);}
        if(!body||typeof body!=='object'||Array.isArray(body))return error('invalidRequest',400);
        const role=body.role===undefined?'member':body.role;
        if(!isPlayerRole(role))return error('invalidRequest',400);
        try{
          const invitation=await ctx.store.invite(ctx.auth.user.id,role);
          return Response.json({invitation:{id:invitation.id,role:invitation.role,url:requestOrigin(request,ctx.config)+'/join#'+invitation.token,expiresAtMs:invitation.expiresAtMs}},{headers});
        }
        catch{return error('inviteUnavailable',409);}
      }
      let body;try{body=await loginBody(request);if(!/^[a-f0-9]{32}$/.test(body.id))throw new Error();}catch{return error('invalidRequest',400);}
      await ctx.store.revoke(ctx.auth.user.id,body.id);return Response.json({ok:true},{headers});
    }),
  };
}
