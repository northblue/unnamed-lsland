import test from 'node:test';
import assert from 'node:assert/strict';
import { ISLES, LEG, STOP, advance, command, groundAt, newTrip, tripHud } from './lagoon.js';
import { bridgeEntrance, bridgePoint, deckHeight, PLATFORM_HEIGHT } from './stationBridge.js';
import { toLagoon } from './lagoonTransit.js';
import { nearbyAction } from './playerInput.js';
import { DIVE_STATION, nearDiveStation } from './diving.js';

test('the home ramp wins over the nearby dive prompt, but not at the equipment rack', () => {
  const { bridge } = ISLES[0];
  const prompt = p => nearbyAction({
    bridge: bridgeEntrance(bridge, toLagoon(p), true),
    diving: { nearby: nearDiveStation(p) },
  });
  const entrance = { x: -12.45, z: 8 };
  assert.ok(nearDiveStation(entrance));
  assert.equal(prompt(entrance), 'bridge');
  assert.equal(prompt(DIVE_STATION), 'dive');
  assert.equal(prompt({ x: -12.35, z: 9.4 }), 'dive');
  assert.equal(nearbyAction({ bridge: true, diving: { active: true } }), 'dive');
});

function cross(id) {
  const s = newTrip(), { bridge } = ISLES[id];
  command(s, 'land', id);
  Object.assign(s, bridgePoint(bridge, -0.8, 0.5));
  for (let i = 0; i < 6; i++) advance(s, 0.04, bridge.dx, bridge.dz);
  assert.equal(s.mode, 'bridge');
  for (let i = 0; i < 150 && !tripHud(s).platform; i++) {
    advance(s, 0.04);
    assert.equal(s.mode, 'bridge');
    assert.ok(deckHeight(bridge, s.distance) > 0);
  }
  assert.ok(tripHud(s).platform);
  assert.equal(deckHeight(bridge, s.distance), PLATFORM_HEIGHT);
  assert.deepEqual({ x: s.x, z: s.z }, ISLES[id].station);
  return s;
}

test('walk both ways on all three bridges, above the sea and beyond the swimming limit', () => {
  for (const { id, bridge } of ISLES) {
    const s = cross(id);
    for (let i = 0; i < 150 && s.mode === 'bridge'; i++) advance(s, 0.04, -bridge.dx, -bridge.dz);
    assert.equal(s.mode, 'walk');
    assert.equal(groundAt(s.x, s.z).island, id);
    const water = bridgePoint(bridge, bridge.span * 0.5);
    Object.assign(s, { mode: 'swim', ...water });
    advance(s, 0.04, bridge.dx, bridge.dz);
    assert.equal(s.mode, 'swim');
  }
});

test('select a stop while waiting or riding and alight automatically on all six routes', () => {
  for (const { id } of ISLES) {
    for (const hops of [1, 2]) {
      const s = cross(id);
      const destination = (id + hops) % ISLES.length;
      command(s, 'train');
      assert.ok(s.waiting);
      if (hops === 1) command(s, 'destination', destination);
      command(s, 'skip');
      assert.equal(s.waiting, false);
      if (hops === 2) command(s, 'destination', destination);
      assert.equal(tripHud(s).destination, destination);
      for (let i = 1; i <= hops; i++) {
        advance(s, STOP + LEG);
        assert.equal(s.mode, i === hops ? 'walk' : 'train');
      }
      assert.equal(s.home, destination);
      assert.equal(s.destination, null);
    }
  }
});

test('cancel an automatic stop, keep riding and use the manual exit', () => {
  const s = cross(0);
  command(s, 'train');
  command(s, 'destination', 1);
  command(s, 'destination', 1);
  command(s, 'skip');
  advance(s, STOP + LEG);
  assert.equal(s.mode, 'train');
  command(s, 'alight');
  assert.equal(s.mode, 'walk');
  assert.equal(s.home, 1);
});
