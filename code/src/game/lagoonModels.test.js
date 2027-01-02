import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { createIsles, createKit, createRailway } from './lagoonModels.js';
import { groundAt, ISLES, SCALE, TRACK, VILLAS, villaPoint } from './lagoon.js';
import { toLagoon } from './lagoonTransit.js';
import { surfPoint, surfWaveHeight } from './surfing.js';
import { OBSTACLES } from './world.js';
import { bridgePoint, PLATFORM_HEIGHT } from './stationBridge.js';

test('the main island landing avoids the original trees and landmarks', () => {
  const { landing, x, z } = ISLES[0];
  for (const obstacle of OBSTACLES) {
    assert.ok(
      Math.hypot(landing.x - x - obstacle.x * SCALE, landing.z - z - obstacle.z * SCALE) > obstacle.radius * SCALE + 1
    );
  }
});

test('no support posts protrude into the walk from the last plank to the boarding point', () => {
  const scene = new THREE.Group(), kit = createKit();
  createRailway(scene, kit);
  scene.updateMatrixWorld(true);
  for (const { station, bridge } of ISLES) {
    const platform = scene.children.find(o => o.position.x === station.x && o.position.z === station.z);
    const { x, z } = bridgePoint(bridge, bridge.span);
    const ray = new THREE.Raycaster(new THREE.Vector3(x, PLATFORM_HEIGHT + 0.8, z),
      new THREE.Vector3(bridge.dx, 0, bridge.dz), 0, bridge.length - bridge.span + 0.45);
    assert.equal(ray.intersectObject(platform, true).length, 0);
  }
  kit.dispose();
});

test('the surf circuit clears the railway, the home footbridge and the villa ladders', () => {
  const scene = new THREE.Group(), kit = createKit();
  createRailway(scene, kit);
  scene.updateMatrixWorld(true);
  const {station} = ISLES[0];
  const bridge = scene.children.find(o => o.position.x === station.x && o.position.z === station.z);
  const ray = new THREE.Raycaster(new THREE.Vector3(), new THREE.Vector3(0, 1, 0));
  const ladders = VILLAS.map((_, i) => villaPoint(i, 1.37, 4));
  let crossings = 0;
  for (const lane of [1.95, 2.25, 2.72]) {
    for (let angle = 0; angle < 2 * Math.PI; angle += 0.005) {
      const {x, z} = toLagoon(surfPoint(angle, lane));
      assert.ok(Math.hypot(x, z) < TRACK - 2);
      assert.ok(ladders.every(p => Math.hypot(x - p.x, z - p.z) > 1.5));
      if (Math.hypot(x - station.x, z - station.z) > 11) continue;
      ray.ray.origin.set(x, -0.5, z);
      const hit = ray.intersectObject(bridge, true)[0];
      if (!hit) continue;
      crossings++;
      const crest = surfWaveHeight(angle, angle / 0.16, lane);
      assert.ok(hit.point.y > (crest + 2) * SCALE);
    }
  }
  assert.ok(crossings > 10);
  kit.dispose();
});

test('only the two outer islands are generated and share their detailed forest', async () => {
  const lagoon = new THREE.Group();
  lagoon.scale.setScalar(1 / SCALE);
  lagoon.position.set(-ISLES[0].x / SCALE, 0, -ISLES[0].z / SCALE);
  const kit = createKit();
  const isles = createIsles(lagoon, kit);
  const [main, park, coral] = isles.roots;
  assert.equal(main, null);
  assert.equal(lagoon.children.length, 2);
  assert.equal(lagoon.getObjectByName('christmas-fir'), undefined);
  const palm = park.getObjectByName('palm-fronds:0');
  isles.update(2, 0, false);
  assert.notEqual(palm.rotation.z, 0);
  isles.update(5, 1, true);
  assert.equal(palm.rotation.z, 0);

  await isles.vegetationReady;
  lagoon.updateMatrixWorld();
  const leaves = park.getObjectByName('Mango').children[1];
  for (const { id, landing } of ISLES.slice(1)) {
    const root = isles.roots[id];
    assert.equal(root.getObjectByName('Mango').children[1].geometry, leaves.geometry);
    assert.ok(root.getObjectByName('Indian Almond'));
    assert.ok(root.getObjectByName('coconut-cluster'));
    let count = 0;
    root.traverse((node) => {
      if (!node.userData.treeKind) return;
      count++;
      const { x, y, z } = lagoon.worldToLocal(node.getWorldPosition(new THREE.Vector3()));
      const land = groundAt(x, z);
      assert.equal(land.island, id);
      assert.ok(Math.abs(land.y - y) < 0.06);
      assert.ok(Math.hypot(x - landing.x, z - landing.z) > 2);
    });
    assert.equal(count, 9);
    for (let i = 0; i < count; i++) {
      const tree = root.getObjectByName(`tree:lagoon:${id}:${i}`);
      assert.equal(tree.userData.treeKind, ['broadleaf', 'umbrella', 'coconut-palm'][i % 3]);
    }
  }
  createRailway(lagoon, kit);
  for (const { station } of ISLES) {
    assert.ok(lagoon.children.some(({ position }) => position.x === station.x && position.z === station.z));
  }
  let disposals = 0;
  leaves.geometry.addEventListener('dispose', () => disposals++);
  isles.dispose();
  kit.dispose();
  assert.equal(disposals, 1);
  assert.equal(coral.getObjectByName('coconut-cluster'), undefined);
});
