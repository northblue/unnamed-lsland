import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three';
import { ISLES, LEG, STOP, PERIOD, TRACK, trainAt } from './lagoon.js';
import { createKit } from './lagoonModels.js';
import { createIslandTrain, trainCabView } from './lagoonTrain.js';

function railway(t) {
  const scene = new T.Group(), kit = createKit();
  const update = createIslandTrain(scene, kit);
  const steam = scene.getObjectByName('locomotive-steam');
  t.after(() => {
    scene.traverse(o => { if (o.isInstancedMesh) o.dispose(); });
    steam.material.dispose();
    steam.geometry.dispose();
    kit.dispose();
  });
  const cars = ['island-locomotive', 'island-coach-1', 'island-coach-2'].map(name => scene.getObjectByName(name));
  return { update, scene, steam, cars };
}

test('the engine leads two coaches on the rails and the driver looks out through a clear window', t => {
  const { update, scene, cars } = railway(t);
  const camera = new T.PerspectiveCamera(47, 16 / 9, .08, 1500);
  const ray = new T.Raycaster();
  for (const {id} of ISLES) {
    for (const offset of [0, STOP + LEG / 2]) {
      const time = id * (STOP + LEG) + offset;
      update(time);
      scene.updateMatrixWorld(true);
      const stop = trainAt(time);
      assert.ok(cars[1].position.distanceTo(new T.Vector3(stop.x, cars[1].position.y, stop.z)) < 1e-6);
      for (const {position} of cars) assert.ok(Math.abs(Math.hypot(position.x, position.z) - TRACK) < 1e-6);
      const local = cars[1].worldToLocal(cars[0].position.clone());
      assert.ok(local.x < -4.9);
      trainCabView(camera, time);
      camera.updateMatrixWorld();
      const eye = cars[0].worldToLocal(camera.position.clone());
      assert.ok(eye.x > .7 && eye.x < 2 && eye.y > 2 && eye.y < 2.7 && Math.abs(eye.z) < .8);
      ray.setFromCamera(new T.Vector2(0, 0), camera);
      assert.equal(ray.intersectObject(cars[0], true).length, 0);
    }
  }
});

test('drive rods stop at stations and wheels are continuous when the timetable wraps', t => {
  const { update, steam, cars } = railway(t);
  const axle = cars[0].children.find(o => o.isGroup);
  update(2);
  const initial = axle.rotation.z;
  assert.equal(steam.visible, false);
  update(STOP);
  assert.equal(axle.rotation.z, initial);
  update(STOP + 2);
  assert.ok(axle.rotation.z > initial);
  assert.ok(steam.visible);
  update(STOP + 2, true);
  assert.equal(steam.visible, false);
  update(PERIOD - .001);
  const before = axle.rotation.z;
  update(PERIOD + .001);
  assert.ok(Math.abs(axle.rotation.z - before) < .001);
});
