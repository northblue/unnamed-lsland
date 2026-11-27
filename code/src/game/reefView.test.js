import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createReefView, REEF_PATCHES } from './reefView.js';
import { seabedHeight, SEA_LEVEL } from './seabed.js';
import { coastRadius, OCEAN_RADIUS } from './world.js';

test('coral gardens stay underwater across the enlarged ocean, with roots on the shared seabed',()=>{
  assert.ok(REEF_PATCHES.length>=24);
  const scene=new THREE.Scene(),view=createReefView(scene);let count=0;
  view.root.traverse(object=>{
    if(!object.isInstancedMesh)return;
    count+=object.count;const matrix=new THREE.Matrix4(),point=new THREE.Vector3();
    for(let i=0;i<object.count;i++){
      object.getMatrixAt(i,matrix);point.setFromMatrixPosition(matrix);
      assert.ok(Math.hypot(point.x,point.z)<OCEAN_RADIUS-1);
      assert.ok(Math.hypot(point.x,point.z)>coastRadius(Math.atan2(point.z,point.x))*1.15);
      assert.ok(Math.abs(point.y-seabedHeight(point.x,point.z)+.015)<.00001);
      assert.ok(point.y<SEA_LEVEL-.6);
    }
  });
  assert.ok(count>900);assert.equal(view.root.children.length,5);view.dispose();assert.equal(scene.children.length,0);
});
test('seagrass sways with anchored roots, reduced motion restores still blades and teardown frees batches',()=>{
  const scene=new THREE.Scene(),view=createReefView(scene),grass=view.root.getObjectByName('seagrass-meadows').geometry;
  const original=grass.attributes.position.array.slice();view.update(2);const moved=grass.attributes.position.array.slice();
  assert.notDeepEqual(moved,original);assert.deepEqual(moved.slice(0,6),original.slice(0,6));
  for(const number of moved)assert.ok(Number.isFinite(number));
  view.update(9,true);assert.deepEqual(grass.attributes.position.array,original);
  let geometries=0,materials=0,instances=0;
  for(const mesh of view.root.children){mesh.geometry.addEventListener('dispose',()=>geometries++);mesh.material.addEventListener('dispose',()=>materials++);mesh.addEventListener('dispose',()=>instances++);}
  view.dispose();assert.equal(geometries,5);assert.equal(materials,5);assert.equal(instances,5);assert.equal(scene.children.length,0);
});

test('close reef models have curved tissue, UV pores, continuous grooved heads and ridged leaves',async()=>{
  const {createCoralGeometry,createGrassGeometry,createKelpGeometry,createCoralBumpMap}=await import('./reefModels.js');
  for(let kind=0;kind<3;kind++) {
    const g=createCoralGeometry(kind);assert.ok(g.attributes.position.count>1000);
    assert.equal(g.attributes.uv.count,g.attributes.position.count);assert.equal(g.attributes.color.count,g.attributes.position.count);
    for(const name of ['position','normal','uv','color'])for(const n of g.attributes[name].array)assert.ok(Number.isFinite(n));
    g.computeBoundingBox();assert.ok(g.boundingBox.max.y<.9);g.dispose();
  }
  for(const make of [createGrassGeometry,createKelpGeometry]){const g=make();g.computeBoundingBox();assert.ok(g.boundingBox.max.z-g.boundingBox.min.z>.03);for(const n of g.attributes.normal.array)assert.ok(Number.isFinite(n));g.dispose();}
  const texture=createCoralBumpMap();assert.equal(texture.image.width,128);assert.ok(Math.max(...texture.image.data)-Math.min(...texture.image.data)>60);texture.dispose();
});
