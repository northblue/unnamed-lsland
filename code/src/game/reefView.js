import * as THREE from 'three';
import { createCoralGeometry, createGrassGeometry, createKelpGeometry, createCoralBumpMap } from './reefModels.js';
import { coastRadius, OCEAN_RADIUS } from './world.js';
import { seabedHeight, SEA_ROCKS } from './seabed.js';
import { surfTrackRadius } from './surfing.js';

// Original procedural scenery: stable positions, no save data or external models.
export const REEF_PATCHES = Array.from({length: 36}, (_, i) => {
  const angle = 2.48 + i * 2.399963;
  const inner = Math.max(coastRadius(angle) * 1.15 + 3.5, surfTrackRadius(angle) + .8);
  const radius = Math.min(OCEAN_RADIUS - 4, inner + (i % 4) * 3.3);
  const x = Math.cos(angle) * radius, z = Math.sin(angle) * radius;
  return {x, z, y: seabedHeight(x, z), angle, index: i};
}).filter(p => SEA_ROCKS.every(r => Math.hypot(p.x-r.x,p.z-r.z) > r.radius+1.5));

export function createReefView(parent, floorHeight = seabedHeight) {
  const root=new THREE.Group();root.name='coral-and-seagrass';parent.add(root);
  const geometries=[],materials=[],meshes=[],matrix=new THREE.Matrix4(),rotation=new THREE.Quaternion(),position=new THREE.Vector3(),scale=new THREE.Vector3(),axis=new THREE.Vector3(0,1,0);
  const palette=['#eb9a84','#c494d9','#d9b76f'],bumpMap=createCoralBumpMap();
  function place(mesh,index,x,z,size,yaw,stretch=1) {
    position.set(x,floorHeight(x,z)-.015,z);scale.set(size,size*stretch,size);rotation.setFromAxisAngle(axis,yaw);
    matrix.compose(position,rotation,scale);mesh.setMatrixAt(index,matrix);
  }
  for(let kind=0;kind<3;kind++) {
    const g=createCoralGeometry(kind),m=new THREE.MeshStandardMaterial({color:palette[kind],vertexColors:true,bumpMap,bumpScale:.012,roughness:.8});geometries.push(g);materials.push(m);
    const mesh=new THREE.InstancedMesh(g,m,REEF_PATCHES.length*3);mesh.name=['staghorn-coral','sea-fan-coral','lobed-coral'][kind];root.add(mesh);meshes.push(mesh);
    let index=0;
    for(const p of REEF_PATCHES)for(let n=0;n<3;n++) {
      const a=p.angle+n*2.4+kind,offset=.3+n*.32;
      place(mesh,index++,p.x+Math.cos(a)*offset,p.z+Math.sin(a)*offset,.55+(p.index%4)*.12,a);
    }
    mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere();
  }
  const grass=createGrassGeometry(),grassMaterial=new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:.9});geometries.push(grass);materials.push(grassMaterial);
  const blades=new THREE.InstancedMesh(grass,grassMaterial,REEF_PATCHES.length*28);blades.name='seagrass-meadows';root.add(blades);meshes.push(blades);
  let index=0;
  for(const p of REEF_PATCHES)for(let n=0;n<28;n++) {
    const a=n*2.399+p.angle,r=.9+(n%6)*.19;
    place(blades,index++,p.x+Math.cos(a)*r,p.z+Math.sin(a)*r,.55+(n%5)*.13,a,.65+(n%4)*.12);
  }
  blades.instanceMatrix.needsUpdate=true;
  // Conservative bounds include the maximum current-driven sway.
  blades.computeBoundingSphere();blades.boundingSphere.radius+=.2;
  const kelp=createKelpGeometry(),kelpMaterial=new THREE.MeshStandardMaterial({color:'#76a56b',vertexColors:true,side:THREE.DoubleSide,roughness:.85});geometries.push(kelp);materials.push(kelpMaterial);
  const fronds=new THREE.InstancedMesh(kelp,kelpMaterial,REEF_PATCHES.length*4);fronds.name='leafy-kelp';root.add(fronds);meshes.push(fronds);
  index=0;
  for(const p of REEF_PATCHES)for(let n=0;n<4;n++) {
    const a=p.angle+n*1.6;place(fronds,index++,p.x+Math.cos(a)*1.4,p.z+Math.sin(a)*1.4,.6+(n%3)*.16,a);
  }
  fronds.instanceMatrix.needsUpdate=true;fronds.computeBoundingSphere();fronds.boundingSphere.radius+=.2;
  const animated=[grass,kelp].map(g=>({geometry:g,base:g.attributes.position.array.slice()}));
  return {root,update(time,reduceMotion=false){
    for(const {geometry,base} of animated) {
      const p=geometry.attributes.position;
      for(let i=0;i<p.count;i++) {
        const y=base[i*3+1],bend=y*y;
        p.setXYZ(i,base[i*3]+(reduceMotion?0:Math.sin(time*.7+y*2)*.19*bend),y,base[i*3+2]+(reduceMotion?0:Math.cos(time*.55+y)*.1*bend));
      }
      p.needsUpdate=true;geometry.computeVertexNormals();
    }
  },dispose(){root.removeFromParent();meshes.forEach(m=>m.dispose());geometries.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());bumpMap.dispose();}};
}
