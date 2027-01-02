import test from 'node:test';
import assert from 'node:assert/strict';
import { SCALE, SWIM_LIMIT, advance, command, groundAt, newTrip } from './lagoon.js';
import { beachLanding, onMainIsland, swimStart, toLagoon, toMain } from './lagoonTransit.js';
import { COURT, OBSTACLES, PARROT_PERCH, POND, SPAWN, TREES, coastRadius, terrainHeight } from './world.js';
import { SURF_STATION } from './surfing.js';
import { DIVE_STATION } from './diving.js';
import { christmasSite } from './christmasSite.js';
import { createIslandState, validateIslandState } from './islandState.js';
import { isPlayerTrapped } from './playerRecovery.js';
import { HUT } from './building.js';

test('Home activities stay at their original positions and elevation on the map', () => {
  const points = [SPAWN, COURT, PARROT_PERCH, POND, DIVE_STATION, SURF_STATION,
    ...TREES.map(([x, z]) => ({ x, z }))];
  for (const p of points) {
    const map = toLagoon(p);
    const local = toMain(map);
    assert.ok(Math.hypot(local.x - p.x, local.z - p.z) < 1e-9);
    const ground = groundAt(map.x, map.z);
    assert.equal(ground.island, 0);
    assert.ok(Math.abs(ground.y / SCALE - terrainHeight(p.x, p.z)) < 1e-9);
  }
});

test('Swimmers can move after entering water around the entire coast, including the lighthouse', () => {
  const points = [SPAWN, { x: -25.7, z: 5 }];
  for (let angle = 0; angle < 2 * Math.PI; angle += 0.08) {
    const r = coastRadius(angle) - 0.7;
    points.push({ x: r * Math.cos(angle), z: r * Math.sin(angle) });
  }
  for (const point of points) {
    const start = swimStart(point);
    assert.equal(groundAt(start.x, start.z).island, -1);
    assert.ok(Math.hypot(start.x, start.z) < SWIM_LIMIT);
    const trip = { ...newTrip(), ...start, mode: 'swim' };
    advance(trip, 0.05, 1, 0);
    assert.ok(trip.x > start.x);
  }
});

test('Automatic swimming hands control back on the beach and leaves a valid v1 save', () => {
  const state = createIslandState();
  state.buildings = [{ id: 'hut:original', type: 'hut', x: 0, z: 0 }];
  state.stone = 9;
  state.pond.gold = 2;
  const huts = state.buildings.map(hut => ({ ...HUT, ...hut }));
  const obstacles = [...OBSTACLES, ...christmasSite(huts)];
  for (const id of [1, 2]) {
    const trip = newTrip();
    command(trip, 'land', id);
    command(trip, 'swim', 0);
    for (let i = 0; i < 750 && !onMainIsland(trip); i++) advance(trip, 0.04);
    assert.ok(onMainIsland(trip));
    const { x, z } = toMain(trip);
    assert.ok(Math.abs(coastRadius(Math.atan2(z, x)) - Math.hypot(x, z)) < 0.15);
    state.player = beachLanding(trip, huts, obstacles);
    assert.ok(state.player);
    assert.equal(isPlayerTrapped(state.player, huts, obstacles), false);
    assert.deepEqual(validateIslandState(state), state);
    command(trip, 'train');
    assert.equal(onMainIsland(trip), false);
  }
});
