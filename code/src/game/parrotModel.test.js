import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createParrotModel} from './parrotModel.js';
import {createParrotView} from './parrotView.js';
import {createExplorerModel} from './explorerModel.js';
import {PARROT_PERCH,SCENERY_TREES,isLand} from './world.js';

test('macaw has layered feather surfaces, hooked beak, facial eyes and eight gripping toes',()=>{
 const bird=createParrotModel();let vertices=0;const geometries=new Set(),materials=new Set();
 bird.root.traverse(o=>{if(!o.isMesh)return;geometries.add(o.geometry);materials.add(o.material);});
 for(const g of geometries){vertices+=g.attributes.position.count;for(const n of g.attributes.position.array)assert.ok(Number.isFinite(n));for(const n of g.attributes.normal.array)assert.ok(Number.isFinite(n));}
 assert.ok(vertices>20000);assert.ok(bird.root.getObjectByName('hooked-upper-beak'));assert.ok(bird.root.getObjectByName('seven-long-tail-feathers'));assert.ok(bird.root.getObjectByName('macaw-left-eye'));assert.ok(bird.root.getObjectByName('macaw-right-eye'));
 assert.equal(bird.root.getObjectByName('macaw-gripping-feet').userData.toeCount,8);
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

test('parrot chat gestures open the beak only while replying and remain still for reduced motion',()=>{
 const bird=createParrotModel(),jaw=bird.root.getObjectByName('macaw-lower-jaw'),head=bird.root.getObjectByName('macaw-head');
 bird.update(1,{chat:'thinking'});assert.equal(jaw.rotation.x,0);assert.ok(head.rotation.z>.1);
 bird.update(1,{chat:'speaking'});assert.ok(jaw.rotation.x<0);const first=jaw.rotation.x;bird.update(1.1,{chat:'speaking'});assert.notEqual(jaw.rotation.x,first);
 bird.update(1.2,{chat:'idle'});assert.equal(jaw.rotation.x,0);bird.update(2,{chat:'speaking',reduceMotion:true});assert.equal(jaw.rotation.x,0);bird.dispose();
});

test('parrot scene hit testing and conversation activity connect to the displayed bird',()=>{
 const scene=new THREE.Scene(),view=createParrotView(scene),bird=scene.getObjectByName('scarlet-macaw');scene.updateMatrixWorld(true);
 const target=new THREE.Box3().setFromObject(bird).getCenter(new THREE.Vector3()),origin=target.clone().add(new THREE.Vector3(2,.2,2));
 assert.ok(view.hit(new THREE.Raycaster(origin,target.clone().sub(origin).normalize())));
 assert.equal(view.hit(new THREE.Raycaster(new THREE.Vector3(100,100,100),new THREE.Vector3(0,1,0))),false);
 const eye = bird.getObjectByName('macaw-left-eye');
 view.update(1,0,false);assert.ok(eye.scale.y<0.2);
 view.setActivity('listening');view.update(1,0,false);assert.equal(eye.scale.y,1);
 view.setActivity('speaking');view.update(1,1,false);assert.ok(bird.getObjectByName('macaw-lower-jaw').rotation.x<0);
 view.setActivity('unknown');view.update(1,1,false);assert.equal(bird.getObjectByName('macaw-lower-jaw').rotation.x,0);view.dispose();
});

test('parrot lands on a moving shoulder, follows its transform and returns when landing becomes unsafe', () => {
  const scene = new THREE.Scene();
  const explorer = createExplorerModel();
  scene.add(explorer.root);
  const view = createParrotView(scene, explorer.shoulderPerch);
  const bird = scene.getObjectByName('scarlet-macaw');
  const branch = bird.position.clone();
  const step = (frame, canLand = true) => view.update(frame / 60, 1, false, 1 / 60, canLand);

  view.command('shoulder', false);
  assert.equal(view.status(), 'tree');
  view.command('shoulder', true);
  assert.equal(view.status(), 'toShoulder');
  for (let frame = 0; frame < 360; frame++) {
    explorer.root.position.x = frame / 60;
    step(frame);
  }
  assert.equal(view.status(), 'shoulder');
  explorer.root.rotateY(Math.PI / 2);
  explorer.root.position.z = 3;
  step(360);
  assert.ok(bird.position.distanceTo(explorer.shoulderPerch.getWorldPosition(new THREE.Vector3())) < 1e-8);
  step(361, false);
  assert.equal(view.status(), 'toTree');
  assert.ok(bird.position.distanceTo(branch) > 1);
  for (let frame = 362; frame < 720; frame++) step(frame);
  assert.equal(view.status(), 'tree');
  assert.ok(bird.position.equals(branch));

  view.command('shoulder', true);
  step(720);
  view.command('tree', true);
  for (let frame = 721; frame < 1080; frame++) step(frame);
  assert.equal(view.status(), 'tree');
  view.dispose();
  explorer.dispose();
});
