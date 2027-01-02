import test from 'node:test';
import assert from 'node:assert/strict';
import { Box3, PerspectiveCamera, Raycaster, Scene, Vector3 } from 'three';
import { createMainIslandCamera } from './mainIslandCamera.js';
import { createParrotView } from './parrotView.js';
import { createExplorerModel } from './explorerModel.js';
import { ISLES, SCALE } from './lagoon.js';
import { SEA_LEVEL, seabedHeight } from './seabed.js';

class Canvas extends EventTarget {
  style = {};
  clientWidth = 1200;
  clientHeight = 820;
  ownerDocument = new EventTarget();
  getRootNode() { return this.ownerDocument; }
  setPointerCapture() {}
  releasePointerCapture() {}
  dispatch(name, properties = {}) {
    const el = name === 'pointerdown' ? this : this.ownerDocument;
    el.dispatchEvent(Object.assign(new Event(name), { pointerId: 1, pointerType: 'mouse', ...properties }));
  }
}

function setup(t) {
  const canvas = new Canvas();
  const camera = new PerspectiveCamera(47, canvas.clientWidth / canvas.clientHeight, 0.08, 1500);
  const view = createMainIslandCamera(camera, canvas);
  t.after(() => view.dispose());
  const player = new Vector3(8, 0.52, 7);
  view.setActive(true, player);
  return { camera, player, canvas, view };
}

test('main-island walk keeps the orbit from the water, including zoom and top view', (t) => {
  const { camera, player, view } = setup(t);
  const arrival = { position: new Vector3(42, 34, 87), target: new Vector3(1, 2, 3) };
  view.setActive(false);
  view.setActive(true, player, arrival);
  assert.ok(camera.position.distanceTo(arrival.position) < 1e-8);
  assert.ok(view.getView().target.distanceTo(arrival.target) < 1e-8);
  view.command('top');
  for (let i = 0; i < 10; i++) view.command('out');
  const delta = camera.position.clone().sub(view.getView().target);
  assert.ok(delta.length() > 200 / SCALE && delta.y > delta.length() * 0.999);
  player.x += 2;
  view.update(1 / 60, true);
  const next = view.getView();
  assert.ok(Math.abs(next.target.x - player.x) < 1e-8);
  assert.ok(next.position.sub(next.target).distanceTo(delta) < 1e-8);
  camera.updateMatrixWorld();
  for (const { x, z } of ISLES) {
    const p = new Vector3(x - ISLES[0].x, 0, z - ISLES[0].z).divideScalar(SCALE).project(camera);
    assert.ok(Math.abs(p.x) < 0.9 && Math.abs(p.y) < 0.9);
  }
});

test('right-dragging releases the explorer until Follow and a dormant camera ignores input', (t) => {
  const { canvas, player, camera, view } = setup(t);
  view.command('focus');
  camera.updateMatrixWorld();
  const pan = () => {
    canvas.dispatch('pointerdown', { button: 2, clientX: 120, clientY: 200 });
    canvas.dispatch('pointermove', { clientX: 240, clientY: 260 });
    canvas.dispatch('pointerup');
    view.update();
  };
  const initial = view.getView();
  pan();
  const moved = view.getView();
  assert.ok(moved.target.distanceTo(initial.target) > 1);
  assert.equal(view.trackingPlayer, false);
  player.x -= 3;
  view.update();
  assert.deepEqual(view.getView(), moved);
  view.command('player');
  assert.ok(Math.abs(view.getView().target.x - player.x) < 1e-8);
  assert.equal(view.trackingPlayer, true);
  view.setActive(false);
  const off = view.getView();
  pan();
  view.command('reset');
  assert.deepEqual(view.getView(), off);
});

test('chat keeps the actual macaw above or beside the panel and returns to the previous orbit', (t) => {
  const { camera, canvas, player, view } = setup(t);
  const scene = new Scene();
  const explorer = createExplorerModel();
  scene.add(explorer.root);
  explorer.root.position.copy(player);
  explorer.root.rotation.y = 1.7;
  const parrot = createParrotView(scene, explorer.shoulderPerch);
  t.after(() => { parrot.dispose(); explorer.dispose(); });
  const bird = parrot.bird;
  const head = bird.getObjectByName('macaw-head');
  view.command('player');
  view.command('left');
  const original = view.getView();
  view.command('parrot-chat', null, player, bird);
  for (const perch of ['tree', 'shoulder']) {
    parrot.command(perch, true);
    for (let i = 0; i < 420; i++) {
      parrot.update(i / 60, 1, true, 1 / 60);
      view.update();
    }
    assert.equal(parrot.status(), perch);
    scene.updateMatrixWorld(true);
    const eye = head.getObjectByName('macaw-left-eye').getWorldPosition(new Vector3());
    const ray = new Raycaster(camera.position, eye.clone().sub(camera.position).normalize());
    const hit = ray.intersectObject(scene)[0];
    assert.equal(hit?.object.parent.name, 'macaw-left-eye');
    const { position, target } = view.getView();
    assert.ok(target.y > bird.position.y && target.y < eye.y);
    const elevation = Math.asin((position.y - target.y) / position.distanceTo(target)) * 180 / Math.PI;
    assert.ok(elevation > 22 && elevation < 28);
    for (const [w, h] of [[1200, 820], [390, 844], [320, 568], [844, 390], [570, 320]]) {
      canvas.clientWidth = w;
      canvas.clientHeight = h;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      view.resize();
      camera.updateMatrixWorld();
      const bounds = new Box3().setFromObject(bird, true);
      for (const point of [eye, bird.position, eye.clone().setY(bounds.max.y)]) {
        const p = point.clone().project(camera);
        const x = (1 + p.x) * w / 2, y = (1 - p.y) * h / 2;
        assert.ok(x > 0 && x < w && y > 0 && y < h);
        assert.ok(w < h ? y < h * 0.34 : x < w - Math.min(390, w * 0.59) - 14);
      }
    }
  }
  view.command('parrot-chat-end');
  assert.equal(camera.view.enabled, false);
  assert.ok(view.getView().position.distanceTo(original.position) < 1e-8);
  assert.ok(view.getView().target.distanceTo(original.target) < 1e-8);
  assert.equal(view.trackingPlayer, true);
  view.command('parrot', null, player, bird);
  assert.ok(view.getView().target.distanceTo(bird.position) < 0.3);
  assert.equal(view.trackingPlayer, false);
});

test('the macaw grips its branch with both feet and clears the hat in both directions', t => {
  const scene = new Scene();
  const explorer = createExplorerModel('girl');
  scene.add(explorer.root);
  const parrot = createParrotView(scene, explorer.shoulderPerch);
  t.after(() => { parrot.dispose(); explorer.dispose(); });
  scene.updateMatrixWorld(true);
  const { bird, root } = parrot;
  const branch = root.children.find(node => node.geometry?.type === 'TubeGeometry');
  for (const x of [-0.06, 0.06]) {
    const foot = bird.localToWorld(new Vector3(x, 0, 0));
    const [hit] = new Raycaster(foot.clone().setY(foot.y + 0.1), new Vector3(0, -1, 0)).intersectObject(branch);
    assert.ok(hit && hit.point.distanceTo(foot) < 0.01);
  }

  const hat = explorer.root.getObjectByName('explorer-body').children.find(
    node => node.children.some(child => child.geometry?.type === 'LatheGeometry'),
  );
  const hatBounds = new Box3().setFromObject(hat, true);
  const birdBounds = new Box3();
  for (const destination of ['shoulder', 'tree']) {
    parrot.command(destination, true);
    for (let i = 0; i < 420; i++) {
      parrot.update(i / 60, 1, false, 1 / 60);
      if (bird.position.length() < 2) {
        assert.ok(!birdBounds.setFromObject(bird, true).intersectsBox(hatBounds), destination + ' frame ' + i);
      }
      if (parrot.status() === destination) break;
    }
    assert.equal(parrot.status(), destination);
  }
});

test('the tree and presents stay in frame on portrait and landscape screens', (t) => {
  const { camera, view } = setup(t);
  const tree = { x: 4, z: -3 };
  view.command('fir', tree);
  for (const aspect of [390 / 844, 1200 / 820, 844 / 390]) {
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    view.resize();
    camera.updateMatrixWorld();
    for (const y of [0.52, 23.5]) {
      const p = new Vector3(tree.x, y, tree.z).project(camera);
      assert.ok(Math.abs(p.x) < 0.01 && Math.abs(p.y) < 0.85);
    }
  }
});

test('sports follow keeps manual turns and stays between the shelf and sea surface during a dive', (t) => {
  const { camera, view } = setup(t);
  const surfer = new Vector3(30, 0.1, 0);
  view.setSurfFollow(true, surfer, 0);
  const start = camera.position.clone();
  view.command('left');
  const rotated = camera.position.clone();
  view.command('lighthouse');
  view.follow(surfer, 0, 1 / 60);
  assert.ok(camera.position.distanceTo(rotated) < 1e-8);
  assert.ok(camera.position.distanceTo(start) > 3);
  view.command('surf-front');
  for (let i = 0; i < 120; i++) view.follow(surfer, 0, 1 / 60);
  assert.ok(camera.position.distanceTo(start) < 0.002);
  const diver = new Vector3(33, -1.2, 0);
  view.setSurfFollow(true, diver, 0, true);
  for (const action of ['left', 'right', 'top', 'side', 'surf-front']) {
    view.command(action);
    view.follow(diver, 0, 1 / 60);
    const { x, y, z } = camera.position;
    assert.ok(y < SEA_LEVEL && y > seabedHeight(x, z));
  }
  view.setSurfFollow(false);
  assert.ok(camera.position.y > 10);
});
