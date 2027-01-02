import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three';
import { FISH } from './lagoon.js';
import { createTankFish } from './tankFish.js';

test('all aquarium species have distinctive skins and stay inside the swimming envelope', t => {
  const skins = new Set();
  for (const kind of FISH) {
    const fish = createTankFish(kind);
    t.after(() => fish.dispose());
    const { root } = fish;
    assert.equal(root.parent, null);
    assert.ok(root.isMesh && !root.children.length);
    assert.ok(root.geometry.index.count / 3 < 4000);
    const map = root.material.map;
    skins.add(map.image.data.slice(map.image.data.length / 2, map.image.data.length / 2 + 1024).join(','));
    const box = new T.Box3();
    for (let frame = 0; frame < 20; frame++) {
      fish.update(frame * 0.09);
      box.expandByObject(root, true);
    }
    const size = box.getSize(new T.Vector3());
    assert.ok(size.x >= 1.08 && size.x <= 1.2);
    assert.ok(box.min.x > -0.69 && box.max.x < 0.69);
    assert.ok(size.y <= 0.82 && size.z <= 0.39);
  }
  assert.equal(skins.size, FISH.length);
});

test('individual tails move independently while the head stays still and resources are shared', () => {
  const a = createTankFish('coral'), b = createTankFish('coral');
  const school = new T.Group();
  school.add(a.root, b.root);
  const disposed = [];
  for (const asset of [a.root.geometry, a.root.material, a.root.material.map])
    asset.addEventListener('dispose', () => disposed.push(asset));
  assert.equal(a.root.geometry, b.root.geometry);
  assert.equal(a.root.material, b.root.material);
  a.update(0);
  b.update(0.4);
  const delta = index => a.root.getVertexPosition(index, new T.Vector3())
    .distanceTo(b.root.getVertexPosition(index, new T.Vector3()));
  let tail = 0;
  const p = a.root.geometry.attributes.position;
  for (let i = 0; i < p.count; i++) {
    if (p.getX(i) < -0.56) tail = Math.max(tail, delta(i));
    if (p.getX(i) > 0.34) assert.equal(delta(i), 0);
  }
  assert.ok(tail > 0.04);
  a.dispose();
  a.dispose();
  assert.deepEqual(school.children, [b.root]);
  assert.equal(disposed.length, 0);
  b.dispose();
  assert.equal(disposed.length, 3);
  assert.equal(school.children.length, 0);
});
