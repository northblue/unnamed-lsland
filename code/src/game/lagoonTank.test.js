import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three';
import { tankPosition } from './lagoonTank.js';

test('a full aquarium keeps all twelve fish inside the glass and separated as food falls', () => {
  const fish = Array.from({length:12}, () => new T.Vector3());
  for (let t = 0; t < 90; t += .085) {
    const elapsed = t % 7;
    for (const [i, center] of fish.entries()) {
      tankPosition(i, t, elapsed, center);
      assert.ok(Math.hypot(center.x, center.z) + 1.14 < 5.98);
      assert.ok(center.y - .65 > 1.22 && center.y + .65 < 6.4);
      for (let j = 0; j < i; j++) assert.ok(center.distanceTo(fish[j]) > 1);
    }
  }
});
