import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three';
import { VILLA_ISLAND, VILLAS, villaPoint, jetty } from './lagoon.js';
import { createKit, createResort } from './lagoonModels.js';

function resort(t) {
  const root = new T.Group(), kit = createKit();
  root.position.set(VILLA_ISLAND.x, 0, VILLA_ISLAND.z);
  const model = createResort(root, kit);
  root.updateMatrixWorld(true);
  t.after(() => {
    model.children.forEach(mesh => mesh.dispose());
    const roofs = model.getObjectByName('palm-thatch');
    roofs.geometry.dispose();
    roofs.material.dispose();
    kit.dispose();
  });
  return model;
}

test('all villas share the same thatch and batched fixtures, with crests above each bungalow', t => {
  const model = resort(t);
  assert.ok(model.children.length <= 8);
  assert.ok(model.children.every(child => child.isInstancedMesh));
  const roofs = model.getObjectByName('palm-thatch');
  assert.equal(roofs.count, VILLAS.length);
  for (const i of VILLAS.keys()) {
    const { x, z } = villaPoint(i, 0, -0.93);
    const ray = new T.Raycaster(new T.Vector3(x, 8, z), new T.Vector3(0, -1, 0));
    const hit = ray.intersectObject(roofs)[0];
    assert.equal(hit.instanceId, i);
    assert.ok(hit.point.y > 5.6);
  }
});

test('the player stands on each terrace with an unobstructed path to the swim ladder', t => {
  const model = resort(t);
  const ray = new T.Raycaster(new T.Vector3(), new T.Vector3(0, -1, 0));
  for (const i of VILLAS.keys()) {
    const player = villaPoint(i, 1.2, 1.5);
    ray.ray.origin.set(player.x, 3.48, player.z);
    ray.far = 3;
    assert.ok(Math.abs(ray.intersectObject(model)[0].point.y - 1.22) < 1e-5);
    for (const dx of [-0.23, 0, 0.23]) {
      for (const z of [1.5, 2.16, 2.84, 3.23, 4]) {
        const point = villaPoint(i, 1.37 + dx, z);
        ray.ray.origin.set(point.x, 3.48, point.z);
        ray.far = z === 4 ? 3.95 : 2.22;
        assert.equal(ray.intersectObject(model).length, 0);
      }
    }
    const { d, side } = VILLAS[i];
    const entry = jetty(side, d);
    ray.ray.origin.set(entry.x, 3, entry.z);
    ray.far = 1.75;
    assert.equal(ray.intersectObject(model).length, 0);
  }
});
