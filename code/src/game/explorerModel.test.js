import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createExplorerModel } from './explorerModel.js';

test('explorer has grounded boots, detailed face and articulated walking joints',()=>{
  const model=createExplorerModel();model.root.updateMatrixWorld(true);
  const box=new THREE.Box3().setFromObject(model.root);
  assert.ok(box.min.y>=-0.005 && box.min.y<0.03);assert.ok(box.max.y<1.7);
  model.update(0,{moving:true});model.update(0.1,{moving:true});
  assert.notEqual(model.root.getObjectByName('left-leg').rotation.x,0);
  assert.notEqual(model.root.getObjectByName('left-arm').rotation.x,0);
  model.update(1,{moving:true,reduceMotion:true});assert.ok(Math.abs(model.root.getObjectByName('left-leg').rotation.x)<0.000001);
  model.dispose();assert.equal(model.root.parent,null);
});

test('fishing grip follows the posed hand through player movement and rotation',()=>{
  const model=createExplorerModel();model.root.position.set(3,0.52,4);model.root.rotation.y=1;
  model.update(1,{fishing:true});
  const grip=model.gripPosition();assert.ok(grip.y>1.1 && grip.y<1.6);
  const hand=model.root.getObjectByName('right-hand').getWorldPosition(new THREE.Vector3());
  assert.ok(grip.distanceTo(hand)<0.000001);
  model.root.position.x+=2;assert.ok(Math.abs(model.gripPosition().x-grip.x-2)<0.000001);
  model.dispose();
});

test('diver looks along travel, fins follow ankle joints and boots return to their land pose',()=>{
  const model=createExplorerModel();model.update(0,{diving:true,reduceMotion:true});model.root.updateMatrixWorld(true);
  const head=model.root.getObjectByName('explorer-head'),ankle=model.root.getObjectByName('left-ankle'),fin=model.root.getObjectByName('left-fin');
  const look=new THREE.Vector3(0,0,-1).transformDirection(head.matrixWorld),finDirection=new THREE.Vector3(0,0,-1).transformDirection(fin.matrixWorld);
  assert.ok(look.z<-.8,'face should look ahead rather than straight at the seabed');
  assert.ok(finDirection.z>.8,'fin should trail behind the foot rather than hang down');
  assert.equal(fin.parent,ankle);assert.equal(model.root.getObjectByName('diver-mask').parent,head);
  const before=new THREE.Vector3(0,0,-.4).applyMatrix4(fin.matrixWorld);ankle.rotation.x+=.1;model.root.updateMatrixWorld(true);
  const tip=new THREE.Vector3(0,0,-.4).applyMatrix4(fin.matrixWorld);assert.ok(tip.distanceTo(before)>.02);
  model.update(1);assert.equal(ankle.rotation.x,0);assert.equal(head.rotation.x,0);assert.equal(fin.visible,false);assert.equal(model.root.getObjectByName('diver-mask').visible,false);model.dispose();
});

test('flutter kicks alternate smoothly, relax during hovering and freeze with the dive clock',()=>{
  const model=createExplorerModel(),left=model.root.getObjectByName('left-leg'),right=model.root.getObjectByName('right-leg');
  model.update(0,{diving:true,moving:true});let maxMoving=0,maxHover=0,previous=left.rotation.x;
  for(let i=1;i<=360;i++) {
    model.update(i/60,{diving:true,moving:true});maxMoving=Math.max(maxMoving,Math.abs(left.rotation.x-right.rotation.x));
    assert.ok(Math.abs(left.rotation.x-previous)<.04);previous=left.rotation.x;
    assert.ok(Math.abs((left.rotation.x+right.rotation.x)/2-.04)<1e-8);
  }
  for(let i=361;i<=600;i++)model.update(i/60,{diving:true});
  for(let i=601;i<=960;i++){model.update(i/60,{diving:true});maxHover=Math.max(maxHover,Math.abs(left.rotation.x-right.rotation.x));}
  assert.ok(maxMoving>maxHover*3);const frozen=model.root.getObjectByName('left-ankle').rotation.x;
  model.update(16,{diving:true});assert.equal(model.root.getObjectByName('left-ankle').rotation.x,frozen);
  model.update(17,{diving:true,reduceMotion:true});const reduced=left.rotation.x;model.update(18,{diving:true,reduceMotion:true});assert.equal(left.rotation.x,reduced);model.dispose();
});

test('changing explorer keeps the rig, perch and fishing pose, including during a dive', () => {
  const model = createExplorerModel();
  const {root, shoulderPerch} = model;
  root.position.set(2, .52, -4);
  root.rotation.y = .7;
  model.update(1,{fishing:true});
  const grip = model.gripPosition();
  const perch = shoulderPerch.getWorldPosition(new THREE.Vector3());
  const short = root.getObjectByName('explorer-short-hair');
  const braids = root.getObjectByName('explorer-braids');
  assert.ok(short.visible && !braids.visible);
  model.setAppearance('girl');
  assert.ok(!short.visible && braids.visible);
  assert.ok(grip.equals(model.gripPosition()));
  assert.ok(perch.equals(model.shoulderPerch.getWorldPosition(new THREE.Vector3())));
  model.update(2,{diving:true});
  model.setAppearance('boy');
  assert.ok(short.visible && !braids.visible);
  assert.ok(root.getObjectByName('diver-mask').visible);
  assert.equal(root.getObjectByName('left-fin').visible,true);
  assert.equal(root.getObjectByName('explorer-head').parent,braids.parent.parent);
  model.dispose();
});
