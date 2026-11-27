import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createDiveState,startDive,endDive,stepDive,changeDiveDepth,toggleDiveAuto,isDiveWater,maxDiveDepth,DIVE_STATION } from './diving.js';
import { SEA_LEVEL,shelfPoint,seabedHeight } from './seabed.js';
import { canWalk } from './world.js';
import { createDiveView } from './diveView.js';
import { createExplorerModel } from './explorerModel.js';
import { createIslandState,validateIslandState } from './islandState.js';

test('diving station is walkable and only nearby players can enter and safely return',()=>{
 const state=createDiveState();assert.ok(canWalk(DIVE_STATION.x,DIVE_STATION.z));assert.equal(startDive(state,{x:0,z:0}),false);
 assert.ok(startDive(state,DIVE_STATION));assert.ok(isDiveWater(state.position.x,state.position.z));
 const save=createIslandState();save.player={...state.shore};assert.deepEqual(validateIslandState(save).player,state.shore);
 const shore=endDive(state);assert.deepEqual(shore,{x:DIVE_STATION.x,z:DIVE_STATION.z});assert.ok(canWalk(shore.x,shore.z));assert.equal(state.active,false);
});
test('diver depth, sea boundary, reef avoidance, pause and control mode remain safe over a tour',()=>{
 const state=createDiveState();startDive(state,DIVE_STATION);let travelled=0;
 for(let i=0;i<12000;i++){
  const before={...state.position};stepDive(state,1/30,{throttle:Math.sin(i/100),steer:i%300<40?.5:0,vertical:i%180<90?1:-1});
  assert.ok(isDiveWater(state.position.x,state.position.z));assert.ok(state.depth>=.65&&state.depth<=maxDiveDepth(state.position.x,state.position.z)+1e-8);
  assert.ok(state.position.y>=seabedHeight(state.position.x,state.position.z)+.419);
  travelled+=Math.hypot(state.position.x-before.x,state.position.z-before.z);
 }
 assert.ok(travelled>50,travelled);const frozen=structuredClone(state);stepDive(state,0);assert.deepEqual(state,frozen);
 toggleDiveAuto(state);assert.equal(state.auto,false);const p={...state.position};stepDive(state,.05,{moveX:1,moveZ:1});assert.ok(Math.hypot(state.position.x-p.x,state.position.z-p.z)<=.121);
 toggleDiveAuto(state);const old={...state.position};stepDive(state,.05);assert.ok(Math.hypot(state.position.x-old.x,state.position.z-old.z)<.2);
 changeDiveDepth(state,100);assert.equal(state.targetDepth,1.8);changeDiveDepth(state,-100);assert.equal(state.targetDepth,.65);
});
test('shared seabed samples match the displayed shelf and give room above the floor',()=>{
 for(let a=0;a<Math.PI*2;a+=.2)for(const t of [.2,.5,.9]){const p=shelfPoint(a,t);assert.ok(Math.abs(seabedHeight(p.x,p.z)-p.y)<.0001);}
 assert.equal(SEA_LEVEL,-.12);
});
test('diving gear and horizontal swim posture restore on land; bubbles stop and resources release',()=>{
 const scene=new THREE.Scene(),view=createDiveView(scene),model=createExplorerModel(),state=createDiveState();scene.add(model.root);
 startDive(state,DIVE_STATION);stepDive(state,.05);view.update(state);assert.ok(scene.getObjectByName('diver-bubbles').visible);
 model.update(1,{diving:true});assert.ok(model.root.getObjectByName('explorer-dive-gear').visible);
 const box=new THREE.Box3().setFromObject(model.root);assert.ok(box.max.z-box.min.z>1);
 model.update(2);assert.equal(model.root.getObjectByName('explorer-dive-gear').visible,false);
 view.update(state,true);assert.equal(scene.getObjectByName('diver-bubbles').visible,false);
 view.dispose();model.dispose();assert.equal(scene.children.length,0);
});

test('unattended auto tour completes repeated circuits without stalling at reef detours',()=>{
 const state=createDiveState();startDive(state,DIVE_STATION);const initial=state.angle;
 for(let i=0;i<54000;i++)stepDive(state,1/60);
 assert.ok(state.angle-initial>Math.PI*4);
});
