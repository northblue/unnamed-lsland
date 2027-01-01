import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { christmasSite } from './christmasSite.js';
import { createChristmasTree } from './christmasTree.js';
import { HUT, placementError } from './building.js';
import { createIslandState, validateIslandState } from './islandState.js';
import { SPAWN, canWalk, circleIntersectsBox, isLand, OBSTACLES, terrainHeight } from './world.js';
import { createIslandPhysics, initIslandPhysics } from './islandPhysics.js';
import { safeRecoveryPosition } from './playerRecovery.js';

test('the Christmas clearing is solid in play but never invalidates a saved central hut', () => {
  const fixtures = christmasSite([]);
  assert.equal(fixtures.length, 7);
  assert.equal(fixtures[0].x, 0);
  assert.equal(fixtures[0].z, 0);
  const obstacles = [...OBSTACLES, ...fixtures];
  assert.ok(canWalk(SPAWN.x, SPAWN.z, [], obstacles));
  assert.ok(!canWalk(0, 0, [], obstacles));
  assert.deepEqual(safeRecoveryPosition([], obstacles), SPAWN);
  for (const f of fixtures) {
    assert.ok(isLand(f.x, f.z, f.radius));
    assert.ok(OBSTACLES.every(o => Math.hypot(o.x - f.x, o.z - f.z) > o.radius + f.radius));
  }
  const state = createIslandState();
  const hut = { id: 'hut:old', type: 'hut', x: 0, z: 0 };
  assert.equal(placementError({ buildings: [], fixtures }, HUT, hut, SPAWN), 'obstacle');
  state.buildings.push(hut);
  assert.deepEqual(validateIslandState(state).buildings, [hut]);
  const moved = christmasSite([{ ...hut, halfX: HUT.halfX, halfZ: HUT.halfZ }]);
  assert.ok(moved.length > 0);
  assert.ok(moved.every(f => !circleIntersectsBox(f, hut, HUT.halfX, HUT.halfZ)));
});

test('Rapier keeps the explorer and roaming pets outside the gifts', async () => {
  await initIslandPhysics();
  const fixtures = christmasSite([]);
  const physics = createIslandPhysics();
  try {
    physics.syncStatics([], fixtures);
    for (const kind of ['player', 'dog', 'cat']) {
      const p = { ...SPAWN, y: terrainHeight(SPAWN.x, SPAWN.z) };
      physics.addActor(kind, kind, p);
      const end = physics.move(kind, p, 0, -7);
      assert.ok(end.z > fixtures[0].radius);
      physics.place(kind, end, false);
    }
  } finally { physics.dispose(); }
});

test('festive display has a tall star, batched decorations and motion-safe, anchored pennants', () => {
  const fixtures = christmasSite([]);
  const tree = createChristmasTree(fixtures);
  const scene = new THREE.Scene();
  scene.add(tree.root);
  const get = name => tree.root.getObjectByName(name);
  tree.root.updateMatrixWorld();
  const star = new THREE.Box3().setFromObject(get('five-point-star'));
  assert.ok(star.max.y > 22 && star.max.y < 24.5);
  const fittings = get('fittings');
  const matrix = new THREE.Matrix4();
  fixtures.slice(1).forEach((post, i) => {
    fittings.getMatrixAt(fittings.count - 2 * (fixtures.length - 1 - i), matrix);
    const center = new THREE.Vector3().setFromMatrixPosition(matrix).applyMatrix4(fittings.matrixWorld);
    assert.ok(Math.hypot(center.x - post.x, center.z - post.z) < 1e-5);
  });
  assert.ok(get('presents').count >= 30);
  assert.equal(get('bows').count, get('presents').count);
  assert.ok(get('lights').count >= 300);
  assert.ok(tree.root.children.length <= 15);
  const flags = get('pennants').geometry.attributes.position;
  assert.ok(flags.count >= 100 * 3);
  tree.update(0, 1, true);
  const still = flags.array.slice();
  tree.update(5, 0, false);
  assert.notDeepEqual(flags.array, still);
  for (let i = 0; i < flags.count; i += 3) {
    assert.deepEqual(flags.array.slice(i * 3, i * 3 + 6), still.slice(i * 3, i * 3 + 6));
  }
  tree.update(10, 0, true);
  const frozen = flags.array.slice();
  tree.update(12, 1, true);
  assert.deepEqual(flags.array, frozen);
  assert.equal(get('halos').material.uniforms.clock.value, 0);
  tree.dispose();
  assert.equal(scene.children.length, 0);
});
