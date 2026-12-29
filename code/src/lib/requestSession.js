import {authMode,isAccountRole} from './authMode.js';
import {sessionStatus} from './sharedAuth.js';

export async function requestSession(request,env=process.env,{runtime}={}) {
  try {
    if(authMode(env)==='shared')return sessionStatus(request,env);
    runtime ||= (await import('./identityRuntime.js')).accountRuntime;
    const {identity,prisma}=runtime(request,env);
    const session=await identity.api.getSession({headers:request.headers,query:{disableCookieCache:true}});
    if(!session)return {ok:false,enabled:true,status:401,error:'authenticationRequired'};
    // Always recheck disabled status and role, even if an auth adapter caches user output.
    const user=await prisma.user.findUnique({where:{id:session.user.id},select:{id:true,name:true,username:true,role:true,disabled:true}});
    if(!user||user.disabled||!isAccountRole(user.role))return {ok:false,enabled:true,status:401,error:'authenticationRequired'};
    return {ok:true,enabled:true,user:{id:user.id,name:user.name,username:user.username,role:user.role}};
  }catch(error){return {ok:false,enabled:true,status:503,error:error.message==='secureConnectionRequired'?'secureConnectionRequired':'authUnavailable'};}
}
