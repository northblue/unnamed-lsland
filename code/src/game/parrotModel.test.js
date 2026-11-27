import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createParrotModel} from './parrotModel.js';
import {createParrotView} from './parrotView.js';
import {PARROT_PERCH,SCENERY_TREES,isLand} from './world.js';

test('macaw has layered feather surfaces, hooked beak, facial eyes and eight gripping toes',()=>{
 const bird=createParrotModel();let vertices=0;const geometries=new Set(),materials=new Set();
 bird.root.traverse(o=>{if(!o.isMesh)return;geometries.add(o.geometry);materials.add(o.material);});
 for(const g of geometries){vertices+=g.attributes.position.count;for(const n of g.attributes.position.array)assert.ok(Number.isFinite(n));for(const n of g.attributes.normal.array)assert.ok(Number.isFinite(n));}
 assert.ok(vertices>20000);assert.ok(bird.root.getObjectByName('hooked-upper-beak'));assert.ok(bird.root.getObjectByName('seven-long-tail-feathers'));assert.ok(bird.root.getObjectByName('macaw-left-eye'));assert.ok(bird.root.getObjectByName('macaw-right-eye'));
 assert.equal(bird.root.getObjectByName('macaw-gripping-feet').children.length,42);
 const box=new THREE.Box3().setFromObject(bird.root);assert.ok(box.max.y<.9&&box.min.y>-.6);assert.ok(box.max.y-box.min.y>1);
 let released=0;for(const g of geometries)g.addEventListener('dispose',()=>released++);bird.dispose();assert.equal(released,geometries.size);
});
test('macaw preens smoothly, keeps feet planted and has independent joints and reduced motion',()=>{
 const a=createParrotModel(),b=createParrotModel(),feet=a.root.getObjectByName('macaw-gripping-feet');const fixed=new THREE.Box3().setFromObject(feet);
 let previous;for(let i=0;i<1800;i++){a.update(i/60);const head=a.root.getObjectByName('macaw-head');if(previous)assert.ok(Math.abs(head.rotation.y-previous)<.03);previous=head.rotation.y;}
 const after=new THREE.Box3().setFromObject(feet);assert.ok(after.min.distanceTo(fixed.min)<1e-8&&after.max.distanceTo(fixed.max)<1e-8);
 assert.equal(b.root.getObjectByName('macaw-head').rotation.y,0);a.update(1,{reduceMotion:true});const still=a.root.getObjectByName('macaw-head').quaternion.clone();a.update(100,{reduceMotion:true});assert.ok(still.equals(a.root.getObjectByName('macaw-head').quaternion));
 a.dispose();b.dispose();
});
test('island macaw branch attaches to an existing scenery tree and removes every scene resource',()=>{
 assert.ok(isLand(PARROT_PERCH.x,PARROT_PERCH.z));assert.ok(SCENERY_TREES.some(t=>Math.hypot(PARROT_PERCH.x-.75-t.x,PARROT_PERCH.z-t.z)<.01));
 const scene=new THREE.Scene(),view=createParrotView(scene);view.update(16,1,false);assert.ok(scene.getObjectByName('scarlet-macaw'));view.dispose();assert.equal(scene.children.length,0);
});
