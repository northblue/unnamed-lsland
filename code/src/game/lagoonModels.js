import * as T from 'three';
import { ISLES, TAU, radius, TRACK, groundAt } from './lagoon.js';
import { deckHeight, PLANK_SPACING, PLATFORM_EDGE, HALF_WIDTH } from './stationBridge.js';
import { createIslandTrain, trainShapes } from './lagoonTrain.js';
import { wheelShapes } from './ferrisWheel.js';
import { createVegetation } from './vegetation.js';
import { createCoralGeometry, createKelpGeometry } from './reefModels.js';

export function group(parent, x = 0, y = 0, z = 0) {
  const g = new T.Group();
  parent.add(g);
  g.position.set(x, y, z);
  return g;
}

// Batch static pieces per moving assembly. All instances use unit geometry.
export function createKit() {
  const shapes = {
    ...wheelShapes(),
    ...trainShapes(),
    box: new T.BoxGeometry(),
    ball: new T.SphereGeometry(1, 12, 8),
    gem: new T.IcosahedronGeometry(1, 0),
    rock: new T.DodecahedronGeometry(1, 0),
    cone: new T.ConeGeometry(1, 1, 16),
    rod: new T.CylinderGeometry(1, 1, 1, 12),
    roof: new T.CylinderGeometry(0.29, 1, 1, 4, 1, false, Math.PI / 4),
    float: new T.TorusGeometry(1, 0.19, 8, 36),
    ring: new T.TorusGeometry(1, 0.075, 7, 36),
    rim: new T.TorusGeometry(1, 0.022, 7, 60),
    branch: createCoralGeometry(0),
    fan: createCoralGeometry(1),
    kelp: createKelpGeometry(),
    rail: new T.TorusGeometry(1, 0.0027, 6, 192),
  };
  const paint = new T.MeshStandardMaterial({ roughness: 0.83 });
  const light = new T.MeshBasicMaterial({ toneMapped: false });
  function assembly(parent, x, y, z) {
    const root = group(parent, x, y, z);
    const batches = new Map();
    function piece(shape, c, x, y, z, w, h, d, rx = 0, ry = 0, rz = 0) {
      const o = new T.Object3D();
      o.position.set(x, y, z);
      o.scale.set(w, h, d);
      o.rotation.set(rx, ry, rz);
      const key = shape + (c[0] === '!' ? '!' : '');
      if (!batches.has(key)) batches.set(key, []);
      batches.get(key).push({ o, color: new T.Color(c.replace('!', '')) });
      return o;
    }
    function beam(c, r, a, b) {
      const start = new T.Vector3(...a),
        end = new T.Vector3(...b);
      const mid = start.clone().lerp(end, 0.5);
      piece('rod', c, mid.x, mid.y, mid.z, r, start.distanceTo(end), r).quaternion.setFromUnitVectors(
        new T.Vector3(0, 1, 0),
        end.sub(start).normalize()
      );
    }
    function finish() {
      for (const [key, items] of batches) {
        const lit = key.endsWith('!');
        const batch = new T.InstancedMesh(shapes[key.replace('!', '')], lit ? light : paint, items.length);
        items.forEach(({ o, color }, i) => {
          o.updateMatrix();
          batch.setMatrixAt(i, o.matrix);
          batch.setColorAt(i, color);
        });
        batch.receiveShadow = batch.castShadow = !lit;
        root.add(batch);
      }
      batches.clear();
      return root;
    }
    return { root, piece, box: (...args) => piece('box', ...args), beam, finish };
  }
  return {
    assembly,
    dispose() {
      Object.values(shapes).forEach((g) => g.dispose());
      paint.dispose();
      light.dispose();
    },
  };
}

const cream = '#fff2cb',
  wood = '#ae6336',
  dark = '#553832',
  lamp = '!#ffeb90',
  red = '#ef5140',
  mint = '#23b9a5';
function beach(parent, id) {
  const g = new T.PlaneGeometry(1, 1, 112, 26),
    points = g.attributes.position;
  const cols = [],
    sand = new T.Color('#ffdf9a'),
    grass = new T.Color('#80ca65');
  for (let j = 0; j <= 26; j++)
    for (let i = 0; i <= 112; i++) {
      const a = (TAU * i) / 112,
        r0 = radius(id, a),
        r = ((r0 + 2) * j) / 26;
      points.setXYZ(j * 113 + i, r * Math.cos(a), Math.min(0.85, 0.12 + (r0 - r) * 0.29), r * Math.sin(a));
      const t = T.MathUtils.smoothstep(r0 - r + Math.sin(5 * a) * 0.65, 2.4, 4.5);
      cols.push(
        ...sand
          .clone()
          .lerp(grass, t)
          .multiplyScalar(0.96 + 0.04 * Math.cos(a * 13 + j))
          .toArray()
      );
    }
  g.setAttribute('color', new T.Float32BufferAttribute(cols, 3));
  g.computeVertexNormals();
  const mesh = new T.Mesh(g, new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide }));
  mesh.receiveShadow = true;
  parent.add(mesh);
}

// Leave the rides, aquarium, station paths, landings and villa pier clear.
const shoreGroves = [
  [
    [10, -6],
    [-7, -12],
    [15, 5],
    [-4, -13],
    [5, -11],
    [-10, -10],
    [13, -4],
    [-13, 8],
    [8, 10],
  ],
  [
    [12, -3],
    [-4, -12],
    [7.2, 8.9],
    [-12, 0],
    [6, -10],
    [3, 10.5],
    [-8, -12],
    [10, -8],
    [-12, -5],
  ],
].flatMap((sites, i) => sites.map(([x, z], j) => ({ id: `lagoon:${i + 1}:${j}`, type: 'wood', island: i + 1, x, z })));

function plantIsles(roots) {
  // createVegetation starts with a palm. Seed it with the final palm to keep
  // the original broadleaf / umbrella / palm order at the outer island sites.
  const plants = createVegetation(roots[1], [shoreGroves.at(-1), ...shoreGroves.slice(0, -1)]);
  const nursery = plants.views.get(shoreGroves[0].id).parent;
  const moved = shoreGroves.map(({ id, island, x, z }, i) => {
    const tree = plants.views.get(id);
    const coast = ISLES[island];
    tree.position.y = groundAt(x + coast.x, z + coast.z).y - 0.04;
    tree.rotation.y = 2.4 * i;
    const palm = tree.userData.treeKind === 'coconut-palm';
    tree.scale.setScalar((palm ? 1.4 : 1) + 0.13 * Math.sin(i * 8.3));
    roots[island].add(tree);
    return tree;
  });
  const ready = plants.setDetailed(true);
  return {
    ready,
    update(time, reduced, viewingTank, camera) {
      plants.update(time, reduced);
      // Hide only the trees between the viewer and the glass during close-ups.
      for (const tree of moved) {
        const { x, z } = tree.position;
        const coast = ISLES[viewingTank];
        tree.visible = !coast || tree.parent !== roots[viewingTank] ||
          x * (camera.x - coast.x) + z * (camera.z - coast.z) <= 0;
      }
    },
    dispose() {
      // Let the forest release all instanced crowns and shared geometry exactly once.
      nursery.add(...moved);
      plants.dispose();
    },
  };
}

export function createIsles(scene, kit) {
  // createGame owns all of island 0, including its interactive resources.
  const roots = [null];
  for (const { id, x, z } of ISLES.slice(1)) {
    const root = group(scene, x, 0, z);
    roots[id] = root;
    beach(root, id);
    const b = kit.assembly(root);
    for (let i = 0; i < 24; i++) {
      const a = i * 2.4 + id,
        r = radius(id, a),
        d = r - 3.3,
        x = d * Math.cos(a),
        z = d * Math.sin(a);
      if ((id === 1 && z > 3 && Math.abs(x) < 9) || (id === 2 && z > 3 && x < 4)) continue;
      for (let j = 0; j < 3; j++)
        b.piece(
          'rock',
          '#8c9c96',
          (r + 0.5) * Math.cos(a + j * 0.05),
          -0.12,
          (r + 0.5) * Math.sin(a + j * 0.05),
          0.92,
          0.54 + j * 0.19,
          0.72,
          0,
          i
        );
      const nearTree = shoreGroves.some((tree) => tree.island === id && Math.hypot(x - tree.x, z - tree.z) < 1.25);
      if (i % 3 === 0 && !nearTree) {
        const y = 0.8;
        b.beam(dark, 0.07, [x, y, z], [x, y + 2.2, z]);
        b.piece('ball', lamp, x, y + 2.3, z, 0.28, 0.33, 0.28);
      }
    }
    for (let k = 0; k < 4; k++) {
      const x = id === 2 ? 7 + k : -10 + k * 2.1,
        z = id === 2 ? 6 - k * 2 : 6 + Math.sin(k) * 2;
      b.piece('rod', cream, x, 1.85, z, 0.055, 2.3, 0.055);
      b.piece('cone', k % 2 ? mint : red, x, 3, z, 1.34, 0.82, 1.34);
      b.box(cream, x, 1.02, z + 1, 0.84, 0.18, 1.96);
    }
    b.finish();
  }
  const forest = plantIsles(roots);
  return {
    roots,
    vegetationReady: forest.ready,
    update(time, daylight, reduceMotion, viewingTank, camera) {
      forest.update(time, reduceMotion, viewingTank, camera);
    },
    dispose: forest.dispose,
  };
}

export function createRailway(scene, kit) {
  const b = kit.assembly(scene);
  for (const r of [TRACK - 0.66, TRACK + 0.66]) b.piece('rail', '#465362', 0, 1.64, 0, r, r, r, Math.PI / 2);
  const sleepers = 5 * Math.ceil((TAU * TRACK) / (5 * 1.4));
  for (let i = 0; i < sleepers; i++) {
    const a = (TAU * i) / sleepers,
      x = TRACK * Math.sin(a),
      z = TRACK * Math.cos(a);
    b.box('#9c613c', x, 1.38, z, 1.31, 0.23, 2.16, 0, a);
    if (i % 5 === 0) {
      b.piece('rod', '#6e5850', x, -4.4, z, 0.49, 11.4, 0.49);
      b.box('#d7975c', x, 1.15, z, 2, 0.33, 2.5, 0, a);
      b.piece('ball', lamp, x + Math.sin(a), 1.68, z + Math.cos(a), 0.14, 0.14, 0.14);
    }
  }
  b.finish();
  for (const { angle, station, id, bridge } of ISLES) {
    const p = kit.assembly(scene, station.x, 0, station.z);
    p.root.rotation.y = angle;
    p.box('#eab475', 0, 1.45, -1.2, 13, 0.55, 4.6);
    p.box(cream, 0, 1.78, 0.79, 12.9, 0.1, 0.26);
    for (const x of [-5.7, 0, 5.7]) {
      for (const z of [-3, 0.4]) p.piece('rod', dark, x, -2.8, z, 0.18, 8, 0.18);
    }
    p.piece('roof', [mint, red, '#448ddd'][id % 3], 4, 4.92, -1.95, 3.32, 1.6, 2.4);
    p.box(cream, 4, 3, -2.2, 3.6, 2.65, 2.1);
    p.box('!#ffe093', 4, 3.1, -1, 2.5, 1.15, 0.12);
    // The first footbridge carries the path above the surf break. Leave its
    // middle span free of piles so riders and divers can cross underneath.
    const { steps, span } = bridge;
    const height = i => deckHeight(bridge, span - i * PLANK_SPACING) - 0.12;
    for (let i = 0; i <= steps; i++) {
      const z = -PLATFORM_EDGE - i * PLANK_SPACING, y = height(i);
      p.box(i % 2 ? '#ecc484' : '#e2b276', 0, y, z, HALF_WIDTH * 2, 0.24, PLANK_SPACING - 0.02);
      if (i % 2) continue;
      for (const x of [-1.18, 1.18]) {
        p.piece('rod', wood, x, y + 0.5, z, 0.09, 1.06, 0.09);
        if (i >= 2) p.beam(wood, 0.08, [x, height(i - 2) + 1, z + 2 * PLANK_SPACING], [x, y + 1, z]);
        if (i % 6 === 0) {
          p.piece('ball', lamp, x, y + 1.06, z, 0.23, 0.23, 0.23);
          if (i && (id !== 0 || i >= 18)) p.piece('rod', dark, x, (y - 10) / 2, z, 0.2, y + 10, 0.2);
        }
      }
    }
    p.finish();
  }
  return createIslandTrain(scene, kit);
}

export { createResort } from './lagoonResort.js';
