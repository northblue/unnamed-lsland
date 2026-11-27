import * as THREE from 'three';
import { DIVE_STATION } from './diving.js';
import { terrainHeight } from './world.js';
import { messages } from './messages.js';
import { SEA_LEVEL } from './seabed.js';
export function createDiveView(scene){
 const root=new THREE.Group();root.name='dive-station';scene.add(root);const geometries=[],materials=[],textures=[];
 function add(g,color,x,y,z,parent=root){geometries.push(g);const m=new THREE.MeshStandardMaterial({color,roughness:.6});materials.push(m);const mesh=new THREE.Mesh(g,m);mesh.position.set(x,y,z);parent.add(mesh);return mesh;}
 const station=new THREE.Group();station.position.set(DIVE_STATION.x,terrainHeight(DIVE_STATION.x,DIVE_STATION.z),DIVE_STATION.z);root.add(station);
 for(const x of [-.55,.55])add(new THREE.CylinderGeometry(.06,.08,1.2,8),'#ae8058',x,.6,0,station);
 add(new THREE.BoxGeometry(1.45,.55,.12),'#f1dfb4',0,1.1,0,station);
 for(const x of [-.22,.22]){const mask=add(new THREE.TorusGeometry(.16,.03,8,24),'#24878c',x,1.13,.10,station);mask.scale.y=.7;}
 add(new THREE.CylinderGeometry(.13,.13,.7,16),'#e4b654',0,.46,.2,station);
 // A tall diver flag, shore halo and bilingual sign remain visible from the island view.
 const halo=add(new THREE.RingGeometry(1.02,1.12,48),'#52c8cc',0,.035,0,station);halo.rotation.x=-Math.PI/2;halo.material.side=THREE.DoubleSide;halo.material.emissive.set('#287d86');halo.material.emissiveIntensity=.45;
 add(new THREE.CylinderGeometry(.035,.05,2.7,10),'#f4e8cb',.85,1.35,0,station);
 const flag=add(new THREE.BoxGeometry(.9,.56,.035),'#d9584c',1.3,2.4,0,station);
 const stripe=add(new THREE.BoxGeometry(.92,.12,.045),'#fff8e7',1.3,2.4,.025,station);stripe.rotation.z=-.48;
 if(typeof document!=='undefined') {
   const canvas=document.createElement('canvas');canvas.width=512;canvas.height=128;const ctx=canvas.getContext('2d');
   ctx.fillStyle='#ecf3df';ctx.fillRect(0,0,512,128);ctx.fillStyle='#21696e';ctx.textAlign='center';ctx.textBaseline='middle';
   ctx.font='bold 40px system-ui, sans-serif';ctx.fillText(messages.zh.diving.station,256,44);
   ctx.font='28px system-ui, sans-serif';ctx.fillText(messages.en.diving.station,256,94);
   const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;textures.push(texture);
   const material=new THREE.SpriteMaterial({map:texture,depthWrite:false});materials.push(material);
   const label=new THREE.Sprite(material);label.position.set(0,3.2,0);label.scale.set(3.1,.775,1);station.add(label);
 }
 const bubbles=new THREE.Group();bubbles.name='diver-bubbles';bubbles.userData.skipWaterReflection=true;root.add(bubbles);
 const g=new THREE.SphereGeometry(1,8,6);geometries.push(g);const m=new THREE.MeshBasicMaterial({color:'#c2f4ef',transparent:true,opacity:.48,depthWrite:false});materials.push(m);
 const dots=new THREE.InstancedMesh(g,m,24);bubbles.add(dots);const matrix=new THREE.Matrix4(),q=new THREE.Quaternion(),position=new THREE.Vector3(),scale=new THREE.Vector3();
 return {root,update(state,reduceMotion=false){
   bubbles.visible=state.active&&!reduceMotion;if(!bubbles.visible)return;
   for(let i=0;i<24;i++){const phase=(state.time*.6+i/24)%1,spread=.03+phase*.12;position.set(state.position.x+Math.sin(i*2.4+state.time)*spread,state.position.y+.1+phase*1.7,state.position.z+Math.cos(i*2.4)*spread);scale.setScalar(position.y<SEA_LEVEL-.06?.018+(i%3)*.007:0);matrix.compose(position,q,scale);dots.setMatrixAt(i,matrix);}dots.instanceMatrix.needsUpdate=true;
 },dispose(){root.removeFromParent();geometries.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());textures.forEach(t=>t.dispose());}};
}
