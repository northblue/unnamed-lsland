import { ISLAND, OCEAN_RADIUS } from './world.js';
export const SEA_LEVEL=-0.12, SEA_BOTTOM=-2.7;
export function shelfPoint(angle,t) {
 return {x:Math.cos(angle)*(ISLAND.x-.1+(OCEAN_RADIUS-ISLAND.x+.1)*t),z:Math.sin(angle)*(ISLAND.z-.1+(OCEAN_RADIUS-ISLAND.z+.1)*t),y:-.3+(SEA_BOTTOM+.08+.3)*Math.pow(t,.72)};
}
export function seabedHeight(x,z) {
 let lo=0,hi=1;
 for(let i=0;i<18;i++){const t=(lo+hi)/2,rx=ISLAND.x-.1+(OCEAN_RADIUS-ISLAND.x+.1)*t,rz=ISLAND.z-.1+(OCEAN_RADIUS-ISLAND.z+.1)*t;if((x/rx)**2+(z/rz)**2>1)lo=t;else hi=t;}
 return -.3+(SEA_BOTTOM+.08+.3)*Math.pow((lo+hi)/2,.72);
}
export const SEA_ROCKS=Array.from({length:42},(_,i)=>{
 const angle=i*2.399,t=.22+((i*17)%31)/31*.65,scale=.22+((i*7)%11)*.055,p=shelfPoint(angle,t);
 return {x:p.x,y:p.y+scale*.25,z:p.z,radius:scale*1.4,scale,angle,index:i};
});
