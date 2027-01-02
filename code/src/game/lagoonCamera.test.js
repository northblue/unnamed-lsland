import test from 'node:test';
import assert from 'node:assert/strict';
import { PerspectiveCamera, Vector3 } from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { advance, command, groundAt, ISLES, newTrip } from './lagoon.js';
import { createIslandView, fireworksView } from './lagoonCamera.js';
import { createLagoonFireworks } from './lagoonFireworks.js';

test('the fireworks shot fits every burst above the three islands on phone and desktop', (t) => {
  const show = createLagoonFireworks();
  t.after(() => show.dispose());
  const { position, cue, reach } = show.root.geometry.attributes;
  for (const aspect of [320 / 568, 390 / 844, 1, 1200 / 820, 844 / 390]) {
    const camera = new PerspectiveCamera(47, aspect, 0.08, 1500);
    const { target, offset } = fireworksView(aspect);
    camera.position.copy(target).add(offset);
    camera.lookAt(target);
    camera.updateMatrixWorld();
    for (const { x, z } of ISLES) {
      const beach = new Vector3(x, 0, z).project(camera);
      assert.ok(Math.abs(beach.x) < .85 && beach.y > -.8 && beach.y < 0);
    }
    const point = new Vector3(), delta = new Vector3();
    for (let i = 0; i < position.count; i++) {
      if (cue.getY(i) <= 0) continue;
      point.fromBufferAttribute(position, i).add(delta.fromBufferAttribute(reach, i)).project(camera);
      assert.ok(Math.abs(point.x) < .99 && point.y < .99, `shell outside frame at ${aspect}`);
    }
  }
});

function setup(id = 0, aspect = 1.6) {
  const camera = new PerspectiveCamera(47, aspect, 0.08, 1500);
  const controls = new OrbitControls(camera);
  const view = createIslandView(camera, controls);
  const trip = newTrip();
  command(trip, 'land', id);
  function frame(preset) {
    view.update(trip, groundAt(trip.x, trip.z).y, 1 / 60, preset, false);
    camera.updateMatrixWorld();
  }
  frame('reset');
  return { camera, controls, trip, frame, view, offset: () => camera.position.clone().sub(controls.target) };
}

test('resuming a walk after the show restores zoom and keeps following the player', () => {
  const { controls, trip, frame, view, offset } = setup(2);
  frame('focus');
  controls.dollyIn(0.82);
  const saved = view.getView(), zoom = offset().length();
  frame('reset');
  view.restore(saved);
  assert.ok(controls.target.distanceTo(saved.target) < 1e-8);
  advance(trip, 0.1, 1, 0);
  frame();
  assert.ok(controls.target.distanceTo(saved.target) > 0.01);
  assert.ok(Math.abs(zoom - offset().length()) < 1e-8);
});

test('walking, swimming and coming ashore keep the chosen orbit and zoom', () => {
  for (const id of [0, 1, 2]) {
    const { camera, controls, trip, frame, offset } = setup(id);
    controls.rotateLeft(1.7);
    controls.rotateUp(0.46);
    controls.dollyOut(0.33);
    assert.ok(controls.getDistance() > 130);
    const orbit = offset();
    const first = controls.target.clone();
    advance(trip, 0.1, 1, 0);
    frame();
    assert.ok(controls.target.distanceTo(first) > 0.01);
    command(trip, 'swim', (id + 1) % 3);
    for (let i = 0; i < 1500 && trip.mode === 'swim'; i++) {
      advance(trip, 1 / 60);
      frame();
      assert.ok(orbit.distanceTo(offset()) < 1e-8);
    }
    assert.equal(trip.home, (id + 1) % 3);
    assert.equal(trip.mode, 'walk');
    camera.aspect = 0.47;
    frame();
    assert.ok(orbit.distanceTo(offset()) < 1e-8);
  }
});

test('free pan stays where placed and Follow can always recover the explorer', () => {
  const { controls, camera, trip, frame } = setup();
  frame('focus');
  assert.ok(controls.enablePan);
  const shift = new Vector3(5, 4, -3);
  camera.position.add(shift);
  controls.target.add(shift);
  const panned = controls.target.clone();
  advance(trip, 0.1, 1, 0);
  frame();
  assert.ok(controls.target.equals(panned));
  frame('focus');
  assert.equal(controls.target.x, trip.x);
  assert.equal(controls.target.z, trip.z);
  assert.ok(controls.getDistance() < 15);
});

test('overhead frames the island and the Christmas view includes both the top and the gifts', () => {
  for (const aspect of [390 / 844, 1200 / 820, 844 / 390]) {
    const { camera, controls, frame } = setup(0, aspect);
    const { x, z } = ISLES[0];
    frame('overhead');
    assert.ok(controls.getPolarAngle() < 0.05);
    for (const dx of [-19, 19]) assert.ok(Math.abs(new Vector3(x + dx, 0, z).project(camera).x) < 0.9);
    frame('fir');
    for (const y of [0, 17.85]) {
      const screen = new Vector3(x, y, z).project(camera);
      assert.ok(Math.abs(screen.y) < 0.85 && Math.abs(screen.x) < 0.9);
    }
  }
});
