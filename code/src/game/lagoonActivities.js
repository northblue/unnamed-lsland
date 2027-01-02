import * as T from 'three';
import { createWheel } from './ferrisWheel.js';
import { group } from './lagoonModels.js';
import { TAU, FISH, BLOCKS, polar, VILLAS, villaPoint, nearbyDeck } from './lagoon.js';
import { depthAt } from './lagoonWater.js';
import { createLagoonTank, tankPosition } from './lagoonTank.js';
import { createTankFish } from './tankFish.js';
import { loadFishCollection } from './fishModel.js';

const gold = '!#ffe593',
  wood = '#995734',
  cream = '#fff0c6',
  teal = '#15877e';
const palette = ['#fa574f', '#ffb52f', '#13bda7', '#497ee3', '#ec639f', '#9977ee'];
export function createPark(root, kit) {
  const wheel = createWheel(root, kit, palette);
  const tent = kit.assembly(root, 7.15, 0.87, 1);
  tent.piece('rod', teal, 0, 0.29, 0, 5.25, 0.6, 5.25);
  tent.piece('rod', cream, 0, 0.66, 0, 5, 0.19, 5);
  tent.piece('rod', '#dc4847', 0, 2.78, 0, 0.77, 4.7, 0.77);
  tent.piece('cone', '#fa5058', 0, 6.46, 0, 5.56, 4, 5.56);
  tent.piece('ball', gold, 0, 8.73, 0, 0.48, 0.48, 0.48);
  const merry = kit.assembly(tent.root);
  for (let i = 0; i < 24; i++) {
    const a = (TAU * i) / 24,
      { x, z } = polar(5.54, a);
    tent.beam(i % 2 ? cream : '#fdb947', 0.135, [x, 4.48, z], [0, 8.53, 0]);
    tent.piece('ball', gold, x, 4.34, z, 0.16, 0.16, 0.16);
    if (i % 3) continue;
    const h = kit.assembly(merry.root, x * 0.68, 2.09, z * 0.68);
    h.root.rotation.y = a;
    const c = i % 2 ? cream : '#fff7ed',
      saddle = palette[(i / 3) % 6];
    h.piece('rod', '#ffbf43', 0.47, 0.45, 0, 0.079, 4.14, 0.079);
    h.piece('ball', c, 0, 0, 0, 0.94, 0.48, 0.37);
    h.box(saddle, 0, 0.34, 0, 0.7, 0.28, 0.77);
    h.beam(c, 0.25, [0.55, 0, 0], [0.74, 0.86, 0]);
    h.piece('ball', c, 0.9, 0.8, 0, 0.47, 0.3, 0.27, 0, 0, -0.28);
    h.piece('cone', saddle, 0.73, 1.16, 0, 0.17, 0.48, 0.17);
    for (const side of [-1, 1]) {
      h.piece('ball', wood, 0.86, 0.93, 0.25 * side, 0.055, 0.055, 0.055);
      for (const j of [-1, 1]) h.beam(c, 0.1, [0.51 * j, 0, 0.21 * side], [0.85 * j, -0.68, 0.21 * side]);
    }
    h.beam(wood, 0.12, [-0.7, 0, 0], [-1.06, -0.55, 0]);
    h.finish();
  }
  tent.finish();
  merry.finish();
  const board = group(root, 0, 1.03, 8.3);
  const pads = [],
    base = kit.assembly(board);
  base.box('#c89056', 0, -0.03, 0, 6.6, 0.4, 6.6);
  const tile = new T.BoxGeometry(0.96, 0.27, 0.96);
  const tilePaint = ['#94d3bd', '#82c6a9'].map((color) => new T.MeshStandardMaterial({ color }));
  for (let i = 0; i < 36; i++) {
    const pad = new T.Mesh(tile, tilePaint[(i + Math.floor(i / 6)) % 2]);
    pad.position.set((i % 6) - 2.5, 0.3, Math.floor(i / 6) - 2.5);
    board.add(pad);
    pads.push(pad);
  }
  base.finish();
  // One raycast tile per column, moved up as the stack grows.
  const cubes = new T.InstancedMesh(new T.BoxGeometry(0.97, 0.58, 0.97), new T.MeshStandardMaterial(), 216);
  const dots = new T.InstancedMesh(new T.CylinderGeometry(0.14, 0.14, 0.1, 12), cubes.material, 864);
  board.add(cubes, dots);
  let count = -1;
  function rebuild(blocks) {
    if (count === blocks.length) return;
    count = blocks.length;
    cubes.count = count;
    dots.count = count * 4;
    pads.forEach((p) => (p.position.y = 0.3));
    blocks.forEach(({ cell, color, level }, i) => {
      const pad = pads[cell],
        { x, z } = pad.position,
        y = 0.59 + level * 0.58;
      pad.position.y = y + 0.13;
      const tint = new T.Color(BLOCKS[color]);
      cubes.setMatrixAt(i, new T.Matrix4().makeTranslation(x, y, z));
      cubes.setColorAt(i, tint);
      for (let j = 0; j < 4; j++) {
        dots.setMatrixAt(
          i * 4 + j,
          new T.Matrix4().makeTranslation(x + ((j % 2) - 0.5) * 0.46, y + 0.33, z + (Math.floor(j / 2) - 0.5) * 0.46)
        );
        dots.setColorAt(i * 4 + j, tint);
      }
    });
    for (const obj of [cubes, dots]) {
      obj.instanceMatrix.needsUpdate = true;
      if (obj.instanceColor) obj.instanceColor.needsUpdate = true;
      obj.computeBoundingSphere();
    }
  }
  const horse = merry.root.children[0];
  return {
    pads,
    board,
    car: wheel.car,
    passenger: wheel.passenger,
    horse,
    update(s, t) {
      wheel.update(t);
      merry.root.rotation.y = t * 0.62;
      merry.root.children.forEach((mount, i) => {
        mount.position.y = 2.09 + 0.16 * Math.sin(t * 1.8 + i);
      });
      rebuild(s.blocks);
    },
  };
}

export function createAquarium(scene, root, kit) {
  const tank = group(root, 0, 0.84, 0);
  const updateTank = createLagoonTank(tank, kit);
  const velocity = new T.Vector3();
  const reef = kit.assembly(scene);
  function cluster(base, x, y, z, n, size) {
    const tint = ['#ff725b', '#feab38', '#f074ae', '#ba7aef', '#51e6c4'][n % 5];
    base.piece('rock', '#567d88', x, y, z, size, size * 0.79, size * 0.88);
    base.piece(n % 2 ? 'branch' : 'fan', tint, x, y + 0.6 * size, z, 1.56 * size, 1.85 * size, 1.56 * size, 0, n);
    base.piece(
      'kelp',
      '#30c18d',
      x + 0.67 * size,
      y + 0.16 * size,
      z + 0.56 * size,
      1.22 * size,
      1.64 * size,
      1.22 * size,
      0,
      n
    );
  }
  for (let i = 0; i < 66; i++) {
    const { x, z } = polar(i % 2 ? 5.4 : 12.6, (TAU * i) / 66);
    cluster(reef, x, -9.45, z, i, 0.9 + 1.15 * (0.5 + 0.5 * Math.sin(i * 2.65)));
  }
  const shallows = kit.assembly(scene);
  for (const i of VILLAS.keys()) {
    for (let j = 0; j < 3; j++) {
      const { x, z } = villaPoint(i, -2.4 + j * 0.67, 4.1 + Math.sin(j * 2 + i));
      cluster(shallows, x, -depthAt(x, z) - 0.11, z, i + j, 0.36 + 0.12 * Math.sin(i + j));
    }
  }
  shallows.finish();
  reef.finish();
  reef.root.traverse((o) => {
    o.castShadow = false;
  });
  const fish = [],
    school = [];
  let collection,
    disposed = false;
  const fallback = new T.SphereGeometry(1, 12, 8);
  const paint = palette.map((color) => new T.MeshStandardMaterial({ color }));
  function make(parent, kind) {
    let model = collection?.create(FISH[kind]);
    if (!model) {
      const holder = group(parent);
      const body = new T.Mesh(fallback, paint[kind]);
      body.scale.set(0.52, 0.28, 0.17);
      holder.add(body);
      const tail = new T.Mesh(fallback, paint[kind]);
      tail.position.x = -0.5;
      tail.scale.set(0.16, 0.24, 0.07);
      holder.add(tail);
      model = {
        root: holder,
        update(t) {
          tail.rotation.y = 0.5 * Math.cos(7 * t);
        },
        dispose: () => holder.removeFromParent(),
      };
    }
    parent.add(model.root);
    return model;
  }
  function removeFish() {
    for (const list of [fish, school]) while (list.length) list.pop().dispose();
  }
  loadFishCollection()
    .then((c) => {
      if (disposed) {
        c.dispose();
        return;
      }
      while (school.length) school.pop().dispose();
      collection = c;
    })
    .catch(() => {}); // Keep animated stand-ins if local GLB loading fails.
  const food = kit.assembly(tank, 0, 6.5, 2.3);
  for (let i = 0; i < 14; i++)
    food.piece('ball', '#f28735', Math.cos(i * 4), 0.36 * Math.sin(i), Math.sin(i * 4), 0.093, 0.093, 0.093);
  food.finish();
  return {
    update(s, t) {
      reef.root.visible = s.mode === 'sub' || s.mode === 'swim';
      updateTank(t);
      while (fish.length > s.fish.length) fish.pop().dispose();
      while (fish.length < s.fish.length) {
        const model = createTankFish(FISH[s.fish[fish.length]]);
        tank.add(model.root);
        fish.push(model);
      }
      if (reef.root.visible || s.mode === 'villa')
        while (school.length < 20) school.push(make(scene, school.length % 4));
      const elapsed = s.time - s.fedAt;
      food.root.visible = elapsed < 4;
      food.root.position.y = 6.13 - elapsed * 0.48;
      food.root.scale.setScalar(1 - T.MathUtils.smoothstep(elapsed, 2.2, 4));
      fish.forEach((f, i) => {
        const pos = tankPosition(i, t, elapsed, f.root.position);
        tankPosition(i, t + 0.025, elapsed + 0.025, velocity).sub(pos);
        // The fish mesh faces local +X. Turn into the actual swimming direction,
        // including ascent, feeding and the return to the normal patrol.
        const pitch = Math.atan2(velocity.y, Math.hypot(velocity.x, velocity.z));
        f.root.rotation.set(0, Math.atan2(-velocity.z, velocity.x), T.MathUtils.clamp(pitch,-.35,.35), 'YXZ');
        f.root.scale.setScalar(1.64 - Math.floor(i / 4) * .16);
        f.update(t + i);
      });
      const deck = nearbyDeck(s);
      school.forEach((f, i) => {
        if (deck >= 0 && i < 7) {
          const a = t * 0.49 + i * 2.4,
            p = villaPoint(deck, Math.cos(a) * 3.7, 5.3 + Math.sin(a) * 1.26);
          f.root.visible = true;
          f.root.position.set(p.x, -0.51 + 0.12 * Math.sin(a * 2), p.z);
          f.root.rotation.y = p.angle - a - Math.PI / 2;
          f.root.scale.setScalar(0.66);
          f.update(t + i);
          return;
        }
        const a = t * 0.17 + i * 0.32,
          { x, z } = polar(6 + (i % 3), a);
        f.root.scale.setScalar(1.05);
        f.root.position.set(x, -4.7 + Math.sin(i + t * 0.53) * 1.45, z);
        f.root.rotation.y = a;
        f.root.visible = s.mode === 'sub' || s.mode === 'swim';
        if (f.root.visible) f.update(t + i);
      });
    },
    dispose() {
      disposed = true;
      removeFish();
      collection?.dispose();
      fallback.dispose();
      paint.forEach((m) => m.dispose());
    },
  };
}

export function createCraft(scene, kit) {
  const boat = kit.assembly(scene);
  for (const [y, c, w, l] of [
    [0, teal, 2.7, 6],
    [0.48, cream, 3, 6.5],
    [0.84, wood, 3.1, 6.7],
  ]) {
    boat.piece('ball', c, 0, y, 0, w * 0.57, 0.55, l * 0.65);
  }
  boat.box('#edbc7e', 0, 1.19, 0, 2.78, 0.21, 5.2);
  for (const side of [-1, 1]) {
    boat.beam(cream, 0.07, [side * 1.32, 1.78, 1.83], [side * 0.59, 1.78, -3.19]);
    for (let i = 0; i < 4; i++)
      boat.beam(
        cream,
        0.044,
        [side * (1.32 - i * 0.24), 0.91, 1.83 - i * 1.65],
        [side * (1.32 - i * 0.24), 1.78, 1.83 - i * 1.65]
      );
    boat.box('#dc6441', side, 1.58, 1.8, 0.72, 0.62, 1.28);
  }
  boat.box(wood, 0, 1.59, -0.76, 1.73, 0.68, 0.57);
  boat.piece('ring', cream, 0, 2, -0.39, 0.44, 0.44, 0.7);
  for (let i = 0; i < 3; i++) boat.box(cream, 0, 2, -0.39, 0.068, 0.92, 0.07, 0, 0, (i * TAU) / 6);
  boat.finish();
  const sub = kit.assembly(scene);
  sub.piece('ball', '#feb638', 0, 0, 0, 1.48, 1.37, 2.85);
  sub.piece('ball', '#2c83aa', 0, 0.05, -1.45, 1.37, 1.22, 1.68);
  sub.piece('ring', cream, 0, 0.04, -1.48, 1.36, 1.2, 1.8);
  for (const i of [-1, 1]) sub.piece('ball', teal, i * 1.1, -0.32, 0.86, 1.1, 0.2, 0.68);
  sub.piece('rod', '#fb9142', 0, 1.44, 0, 0.49, 0.74, 0.49);
  sub.piece('rod', wood, 0, 2, 0, 0.1, 0.64, 0.1);
  sub.finish();
  return { boat: boat.root, sub: sub.root };
}
