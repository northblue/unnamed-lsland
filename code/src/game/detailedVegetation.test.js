import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createVegetation } from './vegetation.js';
import { createGatheringState, gatherResource, resourceSnapshot } from './gathering.js';
import { SCENERY_TREES } from './world.js';

test('detailed trees share meshes and preserve harvesting, palms and perches across switches', async () => {
  const scene = new THREE.Scene(), state = createGatheringState();
  const plants = createVegetation(scene, [...state.resources, ...SCENERY_TREES]);
  const originalPerches = plants.perches();
  const originalState = resourceSnapshot(state.resources);
  const harvest = state.resources[1], root = plants.views.get(harvest.id);
  const [trunk, crown] = root.children;
  assert.equal(plants.detailState, 'off');
  assert.equal(scene.getObjectByName('Mango'), undefined);
  const loading = plants.setDetailed(true);
  assert.equal(plants.detailState, 'loading');
  await loading;
  assert.equal(plants.detailState, 'on');
  assert.deepEqual(resourceSnapshot(state.resources), originalState);
  assert.equal(plants.views.get(harvest.id), root);
  assert.ok(!trunk.visible && !crown.visible);
  assert.equal(plants.perches().length, originalPerches.length);
  for (const [id, tree] of plants.views) {
    const detail = tree.getObjectByName('detailed-vegetation');
    if (tree.userData.treeKind === 'coconut-palm') {
      assert.equal(detail, undefined);
      assert.deepEqual(plants.perches().find(p => p.id === id), originalPerches.find(p => p.id === id));
      continue;
    }
    const model = detail.children[0];
    const height = new THREE.Box3().setFromObject(model).getSize(new THREE.Vector3()).y;
    assert.ok(height > 3 && height < 5);
    assert.ok(tree.userData.perch.y > 1 && tree.userData.perch.y < height);
    if (id.startsWith('tree:')) assert.equal(detail.children.length, 1);
  }
  const coast = plants.views.get('grove:7');
  assert.ok(coast.getObjectByName('Bird of Paradise') && coast.getObjectByName('Monstera'));
  assert.ok(plants.views.get('grove:8').getObjectByName('Indian Almond'));
  const leaves = root.getObjectByName('Mango').children[1];
  const other = coast.getObjectByName('Mango').children[1];
  assert.equal(other.geometry, leaves.geometry);
  assert.equal(other.material, leaves.material);
  assert.ok(leaves.customDepthMaterial);
  plants.update(10, false);
  plants.update(11, true);
  for (let i = 0; i < 3; i++) root.visible = !gatherResource(state, harvest).depleted;
  assert.equal(state.wood, 3);
  assert.ok(!plants.perches().some(p => p.id === harvest.id));
  await plants.setDetailed(false);
  assert.ok(!root.visible && trunk.visible && crown.visible);
  assert.ok(!root.getObjectByName('detailed-vegetation').visible);
  root.visible = true;
  assert.deepEqual(plants.perches(), originalPerches);
  root.scale.setScalar(0.5);
  await plants.setDetailed(true);
  assert.equal(root.scale.y, 0.5);
  assert.ok(!plants.perches().some(p => p.id === harvest.id));
  assert.equal(root.getObjectByName('Mango').children[1], leaves);
  let disposals = 0;
  leaves.geometry.addEventListener('dispose', () => disposals++);
  plants.dispose();
  assert.equal(disposals, 1);
  assert.equal(scene.children.length, 0);
});

test('leaving the island during load never attaches pending trees', async () => {
  const scene = new THREE.Scene();
  const plants = createVegetation(scene, SCENERY_TREES);
  const pending = plants.setDetailed(true);
  plants.dispose();
  await pending;
  assert.equal(scene.children.length, 0);
  for (const root of plants.views.values()) assert.equal(root.getObjectByName('detailed-vegetation'), undefined);
});
