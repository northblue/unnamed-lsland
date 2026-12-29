import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createWater } from './water.js';
import { createPreviewSea } from '../app/water-preview/previewSea.js';
import { createBuoy } from '../app/water-preview/buoy.js';

test('switching the preview at a frozen time preserves the original wave and scales only WateryJS', () => {
  const scene = new THREE.Scene();
  const sea = createPreviewSea();
  const water = createWater(scene, null, {
    sampleWave: sea.sampleWave, reduceMotion: { matches: false },
  });
  const surface = scene.getObjectByName('single-water-reflection');
  const t = 4;
  const x = 0, z = 25;
  const base = surface.position.y;
  const original = base + Math.sin(z * 0.4 - t * 1.2) * 0.045 + Math.sin(z * 1.2 - t * 1.7) * 0.025;
  const swell = sea.sampleWave(x, z, t);
  assert.ok(Math.abs(swell) > 0.001);
  for (const [model, scale, expected] of [
    ['watery', 1, base + swell], ['original', 1.5, original],
    ['watery', 1.5, base + 1.5 * swell], ['watery', 1, base + swell],
  ]) {
    sea.configure(model, scale);
    water.update(t, 0);
    assert.ok(Math.abs(water.surfaceHeight(x, z) - expected) < 1e-6);
    assert.equal(water.surfaceHeight(0, 0), base);
    // RingGeometry's local -Y axis points along +Z after the surface rotation.
    const positions = surface.geometry.attributes.position;
    const { thetaSegments, phiSegments } = surface.geometry.parameters;
    const index = (thetaSegments + 1) * phiSegments / 2 + thetaSegments * 3 / 4;
    assert.ok(Math.abs(base + positions.getZ(index) - expected) < 1e-6);
  }
  water.dispose();
  assert.equal(scene.children.length, 0);
});

test('the moored buoy follows the waterline and local surface normal without horizontal drift', () => {
  const scene = new THREE.Scene();
  const buoy = createBuoy(scene, -10, 21);
  const root = scene.children[0];
  const height = (x, z) => 0.2 * x + 0.1 * z;
  buoy.update(height);
  assert.deepEqual(root.position.toArray(), [-10, height(-10, 21), 21]);
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(root.quaternion);
  assert.ok(up.distanceTo(new THREE.Vector3(-0.2, 1, -0.1).normalize()) < 1e-6);
  buoy.update(() => 0);
  assert.ok(root.quaternion.equals(new THREE.Quaternion()));
  buoy.dispose();
  assert.equal(scene.children.length, 0);
});

test('surface detail adjusts the shader without moving the float or mesh at a paused instant', () => {
  const scene = new THREE.Scene();
  const water = createWater(scene, null, {
    sampleWave: createPreviewSea().sampleWave, waveLighting: true, reduceMotion: { matches: false },
  });
  const surface = scene.getObjectByName('single-water-reflection');
  const { detail, normalMap } = surface.material.uniforms;
  assert.equal(detail.value, 0.6);
  assert.equal(normalMap.value.generateMipmaps, true);
  assert.equal(normalMap.value.minFilter, THREE.LinearMipmapLinearFilter);
  water.update(4, 0);
  const line = water.surfaceHeight(-13.3, 18.5);
  const vertices = surface.geometry.attributes.position.array.slice();
  for (const [percent, expected] of [[0, 0], [35, .35], [100, 1], [125, 1], [-5, 0]]) {
    water.setSurfaceDetail(percent);
    assert.equal(detail.value, expected);
    assert.equal(water.surfaceHeight(-13.3, 18.5), line);
    assert.deepEqual(surface.geometry.attributes.position.array, vertices);
  }
  water.dispose();
});
