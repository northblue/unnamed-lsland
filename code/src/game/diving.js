import { coastRadius, OCEAN_RADIUS, canWalk } from './world.js';
import { surfTrackRadius } from './surfing.js';
import { SEA_LEVEL, SEA_ROCKS, seabedHeight } from './seabed.js';
function divePoint(angle,lane){const radius=Math.min(OCEAN_RADIUS-2.6,surfTrackRadius(angle)+lane);return {x:Math.cos(angle)*radius,z:Math.sin(angle)*radius};}
export const DIVE_STATION={x:-13,z:10,range:2.6};
export function createDiveState(){return {active:false,auto:true,time:0,angle:0,lane:2,depth:1.1,targetDepth:1.1,heading:0,position:null,shore:null,moving:false,avoidSide:1};}
export function nearDiveStation(p){return Math.hypot(p.x-DIVE_STATION.x,p.z-DIVE_STATION.z)<=DIVE_STATION.range;}
export function maxDiveDepth(x,z){return Math.max(.65,Math.min(1.8,SEA_LEVEL-seabedHeight(x,z)-.42));}
export function isDiveWater(x,z){
 const r=Math.hypot(x,z);return Number.isFinite(r)&&r<OCEAN_RADIUS-2.5&&r>coastRadius(Math.atan2(z,x))*1.15+1.1&&SEA_ROCKS.every(rock=>Math.hypot(x-rock.x,z-rock.z)>rock.radius+.8);
}
export function startDive(state,player){
 if(state.active||!nearDiveStation(player))return false;
 const angle=Math.atan2(DIVE_STATION.z,DIVE_STATION.x);let point,lane;
 for(const shift of [0,.04,-.04,.08,-.08,.15,-.15])for(const l of [2,3,1,4]){const p=divePoint(angle+shift,l);if(!point&&isDiveWater(p.x,p.z)){point={...p,angle:angle+shift};lane=l;}}
 if(!point)return false;
 Object.assign(state,createDiveState(),{active:true,shore:{x:player.x,z:player.z},angle:point.angle,lane});
 state.depth=Math.min(state.depth,maxDiveDepth(point.x,point.z));state.targetDepth=state.depth;state.position={x:point.x,y:SEA_LEVEL-state.depth,z:point.z};
 const ahead=divePoint(state.angle+.002,lane);state.heading=Math.atan2(-(ahead.x-point.x),-(ahead.z-point.z));return true;
}
export function endDive(state,buildings=[],obstacles){
 if(!state.active)return null;const origin=state.shore;
 for(let ring=0;ring<18;ring++)for(let i=0;i<(ring?24:1);i++){
  const p={x:origin.x+Math.cos(i/24*Math.PI*2)*ring*.4,z:origin.z+Math.sin(i/24*Math.PI*2)*ring*.4};
  if(canWalk(p.x,p.z,buildings,obstacles)){state.active=false;state.position=null;return p;}
 }
 return null;
}
export function changeDiveDepth(state,amount){state.targetDepth=Math.max(.65,Math.min(1.8,state.targetDepth+amount));}
export function toggleDiveAuto(state){state.auto=!state.auto;if(state.position){state.angle=Math.atan2(state.position.z,state.position.x);state.lane=Math.hypot(state.position.x,state.position.z)-surfTrackRadius(state.angle);}}
export function stepDive(state,seconds,{steer=0,throttle=0,vertical=0,moveX=0,moveZ=0}={}){
 if(!state.active||!Number.isFinite(seconds)||seconds<=0)return state;
 const dt=Math.min(seconds,.1),old=state.position;state.time+=dt;
 let next={x:old.x,z:old.z};
 if(state.auto){
  let laneGoal=Math.max(.6,Math.min(16,state.lane+steer*dt));
  // Choose a clear lane before reaching a reef, so opposite detours do not oscillate.
  const clearAhead=lane=>[.03,.07,.12].every(offset=>{const p=divePoint(state.angle+offset,lane);return isDiveWater(p.x,p.z);});
  if(!clearAhead(laneGoal)){
   const choices=Array.from({length:32},(_,i)=>.6+i*.48).filter(clearAhead);
   choices.sort((a,b)=>Math.abs(a-state.lane)-Math.abs(b-state.lane));if(choices.length)laneGoal=choices[0];
  }
  const desiredLane=state.lane+Math.max(-dt*1.3,Math.min(dt*1.3,laneGoal-state.lane)),radius=Math.hypot(old.x,old.z),angle=state.angle+(2.1+throttle*.8)*dt/radius;
  const p=divePoint(angle,desiredLane);
  if(isDiveWater(p.x,p.z)){next=p;state.angle=angle;state.lane=desiredLane;}
  else for(const side of [state.avoidSide,-state.avoidSide]){
   const lane=Math.max(.6,Math.min(16,state.lane+side*dt*1.3)),p=divePoint(state.angle,lane);
   if(Math.hypot(p.x-old.x,p.z-old.z)>.000001&&isDiveWater(p.x,p.z)){next=p;state.lane=lane;state.avoidSide=side;break;}
  }
 } else {
  const length=Math.hypot(moveX,moveZ),dx=length?moveX/Math.max(1,length)*2.4*dt:0,dz=length?moveZ/Math.max(1,length)*2.4*dt:0;
  for(const [x,z] of [[old.x+dx,old.z+dz],[old.x+dx,old.z],[old.x,old.z+dz]])if(isDiveWater(x,z)){next={x,z};break;}
 }
 changeDiveDepth(state,vertical*dt*.6);
 const limit=maxDiveDepth(next.x,next.z),goal=Math.min(limit,state.targetDepth);
 state.depth=Math.min(limit,Math.max(.65,state.depth+Math.max(-dt*.5,Math.min(dt*.5,goal-state.depth))));
 state.position={x:next.x,y:SEA_LEVEL-state.depth,z:next.z};
 const dx=next.x-old.x,dz=next.z-old.z;state.moving=Math.hypot(dx,dz)>.0001;
 if(state.moving){const aim=Math.atan2(-dx,-dz),turn=Math.atan2(Math.sin(aim-state.heading),Math.cos(aim-state.heading));state.heading+=Math.max(-dt*2.5,Math.min(dt*2.5,turn));}
 return state;
}
export function diveHud(state,player){return {active:state.active,nearby:nearDiveStation(player),auto:state.auto,depth:Number(state.depth.toFixed(1))};}
