import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createCameraControls } from './cameraControls.js';

class Canvas extends EventTarget {
  style = {}; clientWidth = 800; clientHeight = 600;
  ownerDocument = new EventTarget();
  getRootNode() { return this.ownerDocument; }
}
test('grove close-up resets to the island and respects active follow cameras', () => {
  const camera = new THREE.OrthographicCamera(-50, 50, 37, -37, 0.1, 150);
  camera.position.set(23, 28, 31);
  const controls = createCameraControls(camera, new Canvas());
  const original = camera.position.clone();
  controls.command('grove');
  assert.ok(camera.zoom > 4.8);
  controls.command('reset');
  assert.ok(camera.position.distanceTo(original) < 1e-7);
  assert.equal(camera.zoom, 1);
  controls.setSurfFollow(true, { x: 20, y: 1, z: 10 });
  const before = camera.position.clone();
  controls.command('grove');
  assert.ok(camera.position.distanceTo(before) < 1e-7);
  controls.dispose();
});
test('orbit buttons remain rotated through follow updates, forward reset works, and target keeps moving', () => {
  const camera = new THREE.OrthographicCamera(-40,40,37,-37,0.1,150);
  camera.position.set(23,28,31); camera.lookAt(0,0,0);
  const controls = createCameraControls(camera,new Canvas()), player = { x: 20, y: 1, z: 10 };
  controls.setSurfFollow(true,player,0);
  const before = camera.position.clone(); controls.command('left');
  const rotated = camera.position.clone(); assert.ok(rotated.distanceTo(before)>5);
  controls.follow(player,0,1/60); assert.ok(camera.position.distanceTo(rotated)<1e-7);
  const next = { ...player, x: player.x+1 }; controls.follow(next,0,1/60);
  assert.ok(Math.abs(camera.position.x-rotated.x-1)<1e-7);
  controls.command('surf-front');for(let i=0;i<120;i++)controls.follow(player,0,1/60);
  assert.ok(camera.position.distanceTo(before)<0.002);
  controls.command('right'); const right = camera.position.clone();controls.follow(player,0,1/60);
  assert.ok(camera.position.distanceTo(right)<1e-7);
  controls.dispose();
});

test('dive following stays underwater while looking around and returns to the normal land camera',()=>{
 const camera=new THREE.OrthographicCamera(-40,40,37,-37,.1,150);camera.position.set(23,28,31);camera.lookAt(0,0,0);
 const controls=createCameraControls(camera,new Canvas()),p={x:33,y:-1.2,z:0};controls.setSurfFollow(true,p,0,true);
 for(const action of ['left','right','top','side','surf-front']){controls.command(action);controls.follow(p,0,1/60);assert.ok(camera.position.y<-.3);assert.ok(camera.position.y>-2.6);}
 controls.setSurfFollow(false);assert.ok(camera.position.y>10);controls.dispose();
});

test('Christmas view frames both the star and the gifts on rotation and leaves follow mode alone', () => {
  const camera = new THREE.OrthographicCamera(-56, 56, 37, -37, 0.1, 150);
  camera.position.set(23, 28, 31);
  const controls = createCameraControls(camera, new Canvas());
  const tree = { x: 3, z: 5 };
  controls.command('christmas', tree);
  const check = () => {
    camera.updateMatrixWorld();
    for (const y of [0, 26]) {
      const p = new THREE.Vector3(tree.x, y, tree.z).project(camera);
      assert.ok(Math.abs(p.y) < 0.85 && Math.abs(p.x) < 0.01);
    }
  };
  check();
  camera.top = 95; camera.bottom = -95; camera.right = 44; camera.left = -44;
  controls.resize();
  check();
  controls.command('reset');
  assert.equal(camera.zoom, 1);
  controls.setSurfFollow(true, { x: 20, y: 1, z: 10 });
  const before = camera.position.clone();
  controls.command('christmas', tree);
  assert.ok(camera.position.distanceTo(before) < 1e-7);
  controls.dispose();
});

test('on-foot tracking preserves orbit and zoom until overview, landmark or water activity', () => {
  const camera = new THREE.OrthographicCamera(-44, 44, 95, -95, 0.1, 150);
  camera.position.set(23, 28, 31);
  camera.lookAt(0, 0, 0);
  const controls = createCameraControls(camera, new Canvas());
  const player = new THREE.Vector3(0, 0.52, 4);
  controls.command('player', null, player);
  controls.command('left');
  controls.command('in');
  const offset = camera.position.clone().sub(player);
  const beforeJump = camera.position.clone();
  player.y += 1;
  controls.update();
  assert.ok(camera.position.distanceTo(beforeJump) < 1e-7);
  player.y -= 1;
  player.x += 8;
  controls.update();
  assert.ok(camera.position.clone().sub(player).distanceTo(offset) < 1e-7);
  assert.equal(camera.zoom, 3.75);
  controls.command('court');
  assert.equal(controls.trackingPlayer, false);
  controls.command('player', null, player);
  controls.command('reset');
  assert.equal(controls.trackingPlayer, false);
  assert.equal(camera.zoom, 1);
  controls.command('player', null, player);
  controls.setSurfFollow(true, player, 0);
  controls.command('player', null, player);
  assert.equal(controls.trackingPlayer, false);
  controls.dispose();
});
