import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { createWater } from './water.js';
import { createLagoonWater, mainShelfHeight } from './lagoonWater.js';
import { createLagoonFireworks } from './lagoonFireworks.js';
import { ISLES, SCALE, polar, TAU } from './lagoon.js';
import { seabedHeight } from './seabed.js';
import { createFishingState, startCast } from './fishing.js';
import { OCEAN_RADIUS } from './world.js';

test('switching the aurora changes the sky and sea together without interrupting fireworks', (t) => {
  const scene = new T.Group();
  const fireworks = createLagoonFireworks();
  const sea = createLagoonWater(scene, { archipelago: true, fireworks });
  t.after(() => { sea.dispose(); fireworks.dispose(); });
  const sky = scene.children.find(mesh => mesh.renderOrder === -100);
  const surface = scene.children.find(mesh => mesh.renderOrder === 1);
  const { fireworkCenters, fireworkGlows } = surface.material.uniforms;
  assert.equal(fireworkCenters.value, fireworks.centers);
  assert.equal(fireworkGlows.value, fireworks.glows);
  for (const enabled of [false, true]) {
    sea.setAurora(enabled);
    fireworks.update(0.05, 0, false, 900);
    sea.update(1, 0.05, 0, 1, false, null, true);
    assert.equal(sky.visible, true);
    assert.equal(sky.material.uniforms.auroraEnabled.value, enabled);
    assert.equal(surface.material.uniforms.auroraEnabled.value, enabled);
    assert.ok(fireworkGlows.value.every(color => color.getHex() > 0));
  }
});

test('the island reef retains its shelf except where the submarine channel cuts through it', () => {
  assert.equal(mainShelfHeight(-28, 0), seabedHeight(-28, 0));
  for (let i = 0; i < 120; i++) {
    for (const radius of [8, 10, 12]) {
      const {x, z} = polar(radius, TAU * i / 120);
      const height = mainShelfHeight((x - ISLES[0].x) / SCALE, (z - ISLES[0].z) / SCALE);
      assert.ok(height * SCALE < -8.5);
    }
  }
});

test('three islands share one sea, with casting and wave samples in original island units', () => {
  const scene = new T.Scene();
  const islandWater = createWater(scene, null, { archipelago: true, reduceMotion: { matches: false } });
  assert.equal(scene.getObjectByName('single-water-reflection'), undefined);
  assert.ok(scene.getObjectByName('ocean-visitors'));
  assert.ok(scene.getObjectByName('coral-and-seagrass'));
  const outer = new T.Group();
  outer.scale.setScalar(1 / SCALE);
  outer.position.set(-ISLES[0].x / SCALE, 0, -ISLES[0].z / SCALE);
  scene.add(outer);
  const sea = createLagoonWater(outer, { archipelago: true, islandWater });
  const sky = outer.children.find(mesh => mesh.renderOrder === -100);
  const surface = outer.children.find(mesh => mesh.renderOrder === 1);
  const waves = surface.material.uniforms.islandWaves.value;
  const { width, data } = waves.image;
  const i = Math.floor(width * 0.75), j = Math.floor(width * 0.5);
  const x = ((i + 0.5) / width * 2 - 1) * OCEAN_RADIUS;
  const z = ((j + 0.5) / width * 2 - 1) * OCEAN_RADIUS;
  const ray = new T.Raycaster(new T.Vector3(x, 12, z), new T.Vector3(0, -1, 0));
  assert.ok(islandWater.splash(ray));
  sea.setSkyVisible(false);
  islandWater.update(0.1, 0.1);
  sea.update(0.1, 0.1, 1, 1, false, null, true);
  assert.equal(sky.visible, false);
  const hit = islandWater.hitPoint(ray);
  assert.ok(startCast(createFishingState(), {x: 19, z: 0}, hit));
  assert.ok(Math.abs(hit.y - T.DataUtils.fromHalfFloat(data[j * width + i]) / SCALE) < 0.001);
  ray.ray.origin.x = OCEAN_RADIUS + 1;
  assert.equal(islandWater.hitPoint(ray), null);
  sea.setSkyVisible(true);
  assert.equal(sky.visible, true);
  sea.update(0.2, 0.1, 1, 1, true, null, true);
  assert.equal(sky.visible, false);
  let disposed = 0;
  waves.addEventListener('dispose', () => disposed++);
  sea.dispose();
  islandWater.dispose();
  assert.equal(disposed, 1);
});
