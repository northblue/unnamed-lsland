import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three';
import { createPark } from './lagoonActivities.js';
import { createIsles, createKit } from './lagoonModels.js';
import { createExplorerModel } from './explorerModel.js';
import { TAU, ISLES, SCALE } from './lagoon.js';

// Batch bounds span the empty spaces between posts. Test each solid instead.
function solidBoxes(root) {
  const boxes = [];
  root.traverseVisible((node) => {
    if (!node.isMesh) return;
    if (!node.geometry.boundingBox) node.geometry.computeBoundingBox();
    const local = new T.Matrix4();
    for (let i = 0; i < (node.isInstancedMesh ? node.count : 1); i++) {
      if (node.isInstancedMesh) node.getMatrixAt(i, local);
      boxes.push(node.geometry.boundingBox.clone().applyMatrix4(local).applyMatrix4(node.matrixWorld));
    }
  });
  return boxes;
}

test('both explorers stand on the moving cabin floor with space above the hat', () => {
  const kit = createKit();
  const lagoon = new T.Group();
  lagoon.scale.setScalar(1 / SCALE);
  lagoon.position.set(-ISLES[0].x / SCALE, 0, -ISLES[0].z / SCALE);
  const island = new T.Group();
  island.position.set(ISLES[1].x, 0, ISLES[1].z);
  lagoon.add(island);
  const park = createPark(island, kit);
  for (const style of ['boy', 'girl']) {
    const explorer = createExplorerModel(style);
    lagoon.add(explorer.root);
    explorer.root.rotation.y = Math.PI;
    for (let i = 0; i <= 48; i++) {
      const t = (TAU * i) / (48 * 0.235);
      park.update({ blocks: [] }, t);
      explorer.update(t);
      lagoon.worldToLocal(park.passenger.getWorldPosition(explorer.root.position));
      lagoon.updateMatrixWorld();
      const feet = explorer.root.getWorldPosition(new T.Vector3());
      const rider = solidBoxes(explorer.root).reduce((result, box) => result.union(box), new T.Box3());
      const cabin = solidBoxes(park.car);
      assert.ok(cabin.some((box) => Math.abs(box.max.y - feet.y) < 1e-5 &&
        box.min.x < feet.x && box.max.x > feet.x && box.min.z < feet.z && box.max.z > feet.z));
      assert.ok(rider.min.y >= feet.y && rider.min.y - feet.y < 0.02 / SCALE);
      rider.max.y += 0.2 / SCALE;
      assert.ok(cabin.every((box) => !box.intersectsBox(rider)), style + ' needs headroom');
    }
    explorer.dispose();
  }
  kit.dispose();
});

test('all cabins clear each other, the frame, foliage and park scenery for a full turn', async () => {
  const kit = createKit();
  const lagoon = new T.Group();
  const isles = createIsles(lagoon, kit);
  const island = isles.roots[1];
  const park = createPark(island, kit);
  await isles.vegetationReady;
  const rotor = island.getObjectByName('ferris-rotor');
  const cars = island.getObjectsByProperty('name', 'ferris-cabin');
  assert.equal(cars.length, 12);
  // Exclude the rotor and hangers, but test the fixed frame and axle. Check
  // several wind and carousel phases against every point on the wheel.
  rotor.visible = false;
  const scenery = [];
  for (const time of [0, 1.3, 2.8, 4.4]) {
    isles.update(time, 1, false);
    park.update({ blocks: [] }, time);
    lagoon.updateMatrixWorld();
    scenery.push(...solidBoxes(island));
  }
  rotor.visible = true;
  for (let degree = 0; degree <= 360; degree++) {
    const t = T.MathUtils.degToRad(degree) / 0.235;
    park.update({ blocks: [] }, t);
    lagoon.updateMatrixWorld();
    const boxes = cars.map((car) => new T.Box3().setFromObject(car).expandByScalar(0.05));
    boxes.forEach((box, i) => {
      assert.ok(scenery.every((obstacle) => !box.intersectsBox(obstacle)));
      assert.ok(!box.intersectsBox(boxes[(i + 1) % cars.length]));
    });
  }
  isles.dispose();
  kit.dispose();
});
