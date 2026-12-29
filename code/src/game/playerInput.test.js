import test from 'node:test';
import assert from 'node:assert/strict';
import { movement, nearbyAction, stickVector } from './playerInput.js';
import { messages } from './messages.js';

test('stick ignores small drift, keeps screen orientation and caps diagonal speed', () => {
  assert.deepEqual(stickVector(2, 1, 30), { x: 0, z: 0 });
  assert.deepEqual(stickVector(0, -30, 30), { x: 0, z: 1 });
  const partial = stickVector(-15, 0, 30);
  assert.ok(partial.x < 0 && partial.x > -1);
  const diagonal = stickVector(300, 400, 30);
  assert.ok(Math.abs(diagonal.x - 0.6) < 1e-8 && Math.abs(diagonal.z + 0.8) < 1e-8);
});

test('keyboard takes over while pressed and lifting the stick does not release the keyboard', () => {
  const keys = new Set(['KeyW', 'ArrowRight']);
  const stick = stickVector(-20, 20, 20);
  assert.deepEqual(movement(keys, stick), { x: 1, z: 1 });
  assert.deepEqual(movement(keys, stickVector(0, 0, 20)), { x: 1, z: 1 });
  keys.clear();
  assert.deepEqual(movement(keys, stick), stick);
});

test('context actions use the same priority for prompt and interaction, with both languages', () => {
  const state = { diving: {}, surfing: {}, basketball: {}, supplies: {}, target: { type: 'wood', remaining: 0 } };
  assert.equal(nearbyAction(state), null);
  for (const [name, patch, action] of [
    ['target', { type: 'wood', remaining: 1 }, 'wood'],
    ['target', { type: 'stone', remaining: 2 }, 'stone'],
    ['supplies', { nearby: 'crate' }, 'salvage'],
    ['basketball', { canPickup: true }, 'pickup'],
    ['basketball', { held: true }, 'drop'],
    ['surfing', { nearby: true }, 'surf'],
    ['surfing', { active: true }, 'surf'],
    ['diving', { nearby: true }, 'dive'],
    ['diving', { active: true }, 'dive'],
  ]) {
    state[name] = patch;
    assert.equal(nearbyAction(state), action);
    for (const text of [messages.zh, messages.en]) assert.ok(text.touch[action] || text.gather[action]);
  }
  assert.deepEqual(Object.keys(messages.zh.touch).sort(), Object.keys(messages.en.touch).sort());
});
