import test from 'node:test';
import assert from 'node:assert/strict';
import { groundAt, ISLES, TRACK } from './lagoon.js';
import { HALF_WIDTH } from './stationBridge.js';
import { createLagoonFireworks } from './lagoonFireworks.js';

test('rockets lift off over water clear of the railway and station bridges', (t) => {
  const show = createLagoonFireworks();
  t.after(() => show.dispose());
  const { position, reach, cue } = show.root.geometry.attributes;
  const opening = [];
  for (let i = 0; i < cue.count; i++) {
    if (cue.getY(i) >= 0) continue; // Only the rising comets have negative life.
    const x = position.getX(i) + reach.getX(i), z = position.getZ(i);
    assert.equal(groundAt(x, z).island, -1);
    assert.ok(Math.hypot(x, z) < TRACK - 2);
    for (const { station, bridge } of ISLES) {
      const dx = station.x - x, dz = station.z - z;
      const along = Math.max(0, Math.min(bridge.length, dx * bridge.dx + dz * bridge.dz));
      assert.ok(Math.hypot(dx - along * bridge.dx, dz - along * bridge.dz) > HALF_WIDTH);
    }
    if (cue.getX(i) === 0) opening.push(x);
  }
  assert.equal(opening.length, ISLES.length);
  for (const island of ISLES) assert.ok(opening.some(x => Math.abs(x - island.x) < 6));
});

test('all three islands light up together and the visible particle range wraps through the finale', (t) => {
  const show = createLagoonFireworks();
  t.after(() => show.dispose());
  show.update(0, 0, false, 900);
  assert.ok(show.root.visible);
  const opening = show.glows.map(color => color.getHex());
  assert.equal(new Set(opening).size, ISLES.length);
  for (const { id, x, z } of ISLES) {
    const center = show.centers[id];
    assert.ok(opening[id] && Math.abs(center.x - x) < 6 && center.y > 20 && center.z < z);
  }
  const { geometry } = show.root;
  const count = geometry.attributes.position.count;
  const firstRange = { ...geometry.drawRange };
  let reachedFinale = false;
  for (let frame = 0; frame < 18 * 30; frame++) {
    show.update(1 / 30, 0, false, 900);
    const range = geometry.drawRange;
    assert.ok(range.start >= 0 && range.count > 0 && range.start + range.count <= count);
    if (range.start > 0 && range.start + range.count === count) reachedFinale = true;
  }
  assert.ok(reachedFinale);
  assert.deepEqual(geometry.drawRange, firstRange);
  assert.deepEqual(show.glows.map(color => color.getHex()), opening);
});

test('replay and reduced motion restore the opening, daylight clears even the reflections', (t) => {
  const show = createLagoonFireworks();
  t.after(() => show.dispose());
  const frame = () => ({
    clock: show.root.material.uniforms.clock.value,
    colors: show.glows.map(color => color.getHex()),
    centers: show.centers.map(point => point.toArray()),
  });
  show.update(0, 0, false, 900);
  const opening = frame();
  show.update(3, 0, false, 900);
  assert.notDeepEqual(frame().colors, opening.colors);
  show.restart();
  show.update(0, 0, false, 900);
  assert.deepEqual(frame(), opening);
  show.update(5, 0, true, 900);
  assert.deepEqual(frame(), opening);
  show.update(1, 1, true, 900);
  assert.equal(show.root.visible, false);
  assert.ok(show.glows.every(color => color.getHex() === 0));
});
