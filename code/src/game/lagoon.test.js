import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ISLES,
  RIDES,
  STOP,
  LEG,
  PERIOD,
  TRACK,
  VILLAS,
  VILLA_ISLAND,
  TAU,
  polar,
  villaPoint,
  trainAt,
  advance,
  command,
  groundAt,
  newTrip,
  tripHud,
} from './lagoon.js';
import { createTides } from './tidalPool.js';
import { depthAt } from './lagoonWater.js';
import { messages } from './messages.js';

test('home stays anchored and every island and ride is accessible in both languages', () => {
  assert.equal(ISLES[0].key, 'home');
  assert.equal(ISLES[0].angle, -Math.PI / 3);
  assert.equal(new Set(ISLES.map(i => i.key)).size, ISLES.length);
  for (const { lagoon } of [messages.zh, messages.en]) {
    assert.equal(lagoon.islands.length, ISLES.length);
    for (const { id, rides } of ISLES) {
      assert.ok(lagoon.islands[id]);
      assert.equal(RIDES[id], rides);
      for (const ride of rides) {
        assert.ok(lagoon[ride]);
        const trip = newTrip();
        command(trip, 'land', id);
        command(trip, ride);
        assert.equal(trip.mode, ride);
      }
    }
  }
});

test('map, swim and train ignore destinations outside the configured route', () => {
  for (const id of [ISLES.length, -1, 1.5, '1', 'length']) {
    const trip = newTrip();
    command(trip, 'land', id);
    command(trip, 'swim', id);
    assert.equal(trip.mode, 'map');
    command(trip, 'train');
    command(trip, 'destination', id);
    assert.equal(trip.destination, null);
  }
});

test('replaying and leaving the fireworks preserves the map or the exact spot on each island', () => {
  for (const id of [null, ...ISLES.keys()]) {
    const trip = newTrip();
    if (id !== null) command(trip, 'land', id);
    trip.x += 0.35;
    const before = structuredClone(trip);
    command(trip, 'fireworks');
    advance(trip, 1, 1, 1);
    command(trip, 'fireworks');
    assert.equal(tripHud(trip).mode, 'fireworks');
    command(trip, 'exit');
    assert.deepEqual(trip, { ...before, time: before.time + 1 });
  }
});

test('All landings are on dry land and the train stops at every island once per circuit', () => {
  assert.equal(PERIOD, ISLES.length * (STOP + LEG));
  for (const { id, landing, station } of ISLES) {
    assert.equal(groundAt(landing.x, landing.z).island, id);
    const t = id * (STOP + LEG);
    assert.equal(trainAt(t + 0.1).station, id);
    assert.equal(trainAt(t + STOP - 0.01).station, id);
    assert.equal(trainAt(t + STOP + 0.01).station, -1);
    assert.equal(trainAt(t + STOP + 0.01).next, (id + 1) % ISLES.length);
    const train = trainAt(t);
    assert.ok(Math.abs(Math.hypot(train.x - station.x, train.z - station.z) - 2) < 1e-6);
  }
  assert.deepEqual(trainAt(PERIOD), trainAt(0));
  for (let i = 1; i <= PERIOD * 10; i++) {
    const before = trainAt((i - 1) / 10),
      p = trainAt(i / 10);
    assert.ok(Math.hypot(before.x - p.x, before.z - p.z) < 1.03);
    assert.ok(Math.abs(Math.hypot(p.x, p.z) - TRACK) < 1e-6);
    assert.equal(groundAt(p.x, p.z).island, -1);
  }
});
test('Waiting and riding go to the requested station, and alighting requires a stop', () => {
  for (const { id } of ISLES) {
    const s = newTrip();
    advance(s, 65);
    command(s, 'land', id);
    command(s, 'train');
    if (s.waiting) command(s, 'skip');
    assert.equal(tripHud(s).station, id);
    assert.equal(s.waiting, false);
    advance(s, STOP + 0.3);
    command(s, 'alight');
    assert.equal(s.mode, 'train');
    advance(s, LEG);
    command(s, 'alight');
    assert.equal(s.mode, 'walk');
    assert.equal(s.home, (id + 1) % ISLES.length);
  }
});
test('All swim routes cross water and end on land, manual input cancels autopilot', () => {
  for (const { id } of ISLES)
    for (const target of ISLES.filter((i) => i.id !== id)) {
      const s = newTrip();
      command(s, 'land', id);
      command(s, 'swim', target.id);
      let wet = false;
      for (let i = 0; i < 1500 && s.mode === 'swim'; i++) {
        advance(s, 1 / 60);
        if (groundAt(s.x, s.z).island < 0) wet = true;
      }
      assert.equal(s.mode, 'walk');
      assert.equal(s.home, target.id);
      assert.ok(wet);
      command(s, 'swim', id);
      advance(s, 0.05, 1, 0);
      assert.equal(s.target, null);
    }
});
test('The boat clears the railway, all villa decks are over water and the submarine clears the reef floor', () => {
  for (const i of VILLAS.keys()) {
    const p = villaPoint(i);
    assert.equal(groundAt(p.x, p.z).island, -1);
    assert.ok(Math.hypot(p.x, p.z) < TRACK - 5);
  }
  for (let i = 0; i < 360; i++) {
    for (const r of [8, 10, 12]) {
      const p = polar(r, (TAU * i) / 360);
      assert.ok(depthAt(p.x, p.z) > 8.5);
    }
  }
  const s = newTrip();
  command(s, 'boat');
  advance(s, 0.1);
  assert.ok(Math.hypot(s.x, s.z) > TRACK + 6);
  for (const { id } of ISLES) {
    advance(s, TAU / ISLES.length / 0.15);
    command(s, 'dock');
    assert.equal(s.home, (id + 1) % ISLES.length);
    assert.equal(s.mode, 'walk');
    command(s, 'boat');
  }
  command(s, 'map');
  command(s, 'sub');
  command(s, 'cabin');
  command(s, 'dive');
  advance(s, 4);
  assert.equal(s.depth, 6);
  assert.ok(s.cabin);
  command(s, 'dive');
  advance(s, 4);
  assert.equal(s.depth, 0);
  command(s, 'exit');
  assert.equal(s.cabin, false);
});
test('The comparison keeps the same villa and deck location', () => {
  const s = newTrip();
  command(s, 'land', VILLA_ISLAND.id);
  command(s, 'villa');
  command(s, 'next');
  const before = tripHud(s);
  command(s, 'water');
  assert.deepEqual(tripHud(s), { ...before, clearWater: false });
  for (const i of VILLAS.keys())
    for (const dx of [-2.45, 2.45])
      for (const dz of [-2.7, 2.7]) {
        const { x, z } = villaPoint(i, dx, dz);
        assert.ok(depthAt(x, z) > 0);
      }
});
test('Every villa has a swimmable ladder. Only nearby swimmers can climb back onto that deck', () => {
  const s = newTrip();
  command(s, 'land', VILLA_ISLAND.id);
  command(s, 'villa');
  for (const i of VILLAS.keys()) {
    command(s, 'splash');
    assert.equal(s.mode, 'swim');
    assert.equal(groundAt(s.x, s.z).island, -1);
    const z = s.z;
    advance(s, 0.1, 0, 1);
    assert.ok(s.z > z);
    assert.equal(tripHud(s).deck, i);
    command(s, 'climb');
    assert.equal(s.mode, 'villa');
    assert.equal(s.villa, i);
    command(s, 'next');
  }
  command(s, 'splash');
  s.x = s.z = 0;
  command(s, 'climb');
  assert.equal(s.mode, 'swim');
  assert.equal(tripHud(s).deck, -1);
});
test('Fish and bricks stay in this session. Rides require the right island.', () => {
  const s = newTrip();
  command(s, 'land', 1);
  command(s, 'tank');
  assert.equal(s.mode, 'walk');
  command(s, 'bricks');
  command(s, 'color', 2);
  for (let i = 0; i < 10; i++) command(s, 'block', 18);
  assert.equal(s.blocks.length, 6);
  assert.equal(s.blocks[5].color, 2);
  command(s, 'undo');
  assert.equal(s.blocks.length, 5);
  command(s, 'map');
  command(s, 'land', 2);
  command(s, 'tank');
  for (let i = 0; i < 20; i++) command(s, 'add', 2);
  assert.equal(s.fish.length, 12);
  command(s, 'feed');
  assert.ok(tripHud(s).fed);
  advance(s, 5);
  assert.equal(tripHud(s).fed, false);
  command(s, 'remove');
  assert.equal(s.fish.length, 11);
  assert.equal(newTrip().blocks.length, 0);
  assert.equal(newTrip().fish.length, 4);
  assert.deepEqual(Object.keys(messages.zh.lagoon).sort(), Object.keys(messages.en.lagoon).sort());
});
test('Shallow waves block at the beach, propagate, stay bounded and settle', () => {
  const tides = createTides(43, (x) => (x >= 14 ? 0 : 2));
  assert.equal(tides.stir(18, 32), false);
  assert.equal(tides.stir(10, 32), true);
  for (let i = 0; i < 60; i++) tides.step(1 / 60);
  assert.ok(tides.h.some((h) => Math.abs(h) > 1e-5));
  assert.ok(tides.h.every((h, i) => Math.abs(h) <= 0.281 && (i % 43 < 25 || h === 0)));
  for (let i = 0; i < 200; i++) tides.step(1 / 60);
  assert.ok(tides.h.every((h) => h === 0));
});
