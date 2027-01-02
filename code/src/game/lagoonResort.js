import * as T from 'three';
import { VILLAS, VILLA_ISLAND, villaPoint } from './lagoon.js';

const timber = '#884931', teak = '#bd7343', cane = '#e3ad72', linen = '#fff0ce';
const bronze = '#534034', lamp = '!#ffe29b', sides = [-1, 1];

// Taper each course towards the ridge. Slightly uneven tips, the darker cut
// edges and the shadow under the next course are shared by all five roofs.
function palmThatch() {
  const points = [], colors = [];
  const straw = ['#e9ac57', '#f0b966', '#dea154', '#ecc079', '#e0a95c'].map(c => new T.Color(c));
  function quad(a, b, c, d, tint, bottom, top) {
    for (const p of [a, b, c, a, c, d]) {
      points.push(...p);
      const shade = p === a || p === b ? bottom : top;
      colors.push(tint.r * shade, tint.g * shade, tint.b * shade);
    }
  }
  for (let face = 0; face < 4; face++) {
    const sign = face < 2 ? 1 : -1;
    const point = (u, t, lift) => {
      const x = 2.69 - 1.96 * t, z = 2.32 - 2.23 * t;
      const y = 3.81 + 1.68 * t + 0.46 * t * t + lift;
      return face % 2 ? [sign * x, y, -1.21 - sign * z * u] : [sign * u * x, y, -1.21 + sign * z];
    };
    for (let row = 0; row < 7; row++) {
      const t = row / 7, next = (row + 1) / 7;
      const n = Math.ceil((face % 2 ? 30 : 35) - 26 * t);
      for (let j = 0; j < n; j++) {
        const u = 2 * j / n - 1, v = 2 * (j + 1) / n - 1;
        const seed = (row * 37 + j * 71 + face * 17);
        const tint = straw[Math.floor(Math.abs(Math.sin(seed)) * 127) % straw.length];
        const tip = 0.085 + Math.sin(seed * 0.76) * 0.032;
        const a = point(u, t, tip), b = point(v, t, tip + 0.012);
        quad(a, b, point(v, next, 0), point(u, next, 0), tint, 1, 0.63);
        quad(point(u, t, -0.025), point(v, t, -0.025), b, a, tint, 0.39, 0.85);
      }
      // Backing palm mat under the small gaps between adjacent bundles.
      quad(point(-1, t, -0.025), point(1, t, -0.025), point(1, next, -0.025), point(-1, next, -0.025), straw[2], 0.4, 0.4);
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(points, 3));
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
}

function lantern(p, x, y, z) {
  p.box(bronze, x, y - 0.14, z, 0.25, 0.055, 0.25);
  p.box(lamp, x, y, z, 0.19, 0.245, 0.19);
  p.box(bronze, x, y + 0.14, z, 0.26, 0.058, 0.26);
  p.box(cane, x, y, z, 0.21, 0.025, 0.21);
}

function boardwalk(p) {
  const end = VILLAS.at(-1).d + 0.94;
  for (let z = 12, i = 0; z < end; z += 0.37, i++) {
    p.box(i % 2 ? '#d5975c' : cane, 0, 1.04, z, 2.14, 0.19, 0.355);
  }
  for (const s of sides) {
    p.box(timber, s * 0.89, 0.9, (12 + end) / 2, 0.18, 0.19, end - 12);
    let previous;
    for (let i = 0; i < 15; i++) {
      const z = 12.2 + i * 1.75;
      if (VILLAS.some(v => v.side === s && Math.abs(z - v.d) < 0.95)) continue;
      p.piece('rod', timber, s, -0.73, z, 0.106, 5.17, 0.106);
      if (i % 2 === 0) lantern(p, s, 1.99, z);
      if (previous && z - previous < 2) {
        const mid = [s, 1.53, (previous + z) / 2];
        p.beam(linen, 0.024, [s, 1.77, previous], mid);
        p.beam(linen, 0.024, mid, [s, 1.77, z]);
      }
      previous = z;
    }
  }
  for (const { d, side } of VILLAS) {
    for (let j = 0; j < 5; j++) p.box(j % 2 ? cane : '#d59a66', side * (1.18 + j * 0.25), 1.08, d, 0.24, 0.16, 1.64);
  }
}

function bungalow(p, accent) {
  p.box(timber, 0, 2.51, -1.21, 3.99, 2.61, 3.16);
  for (let i = 0; i < 13; i++) {
    p.box(i % 3 ? '#ecbb82' : '#e8b478', 0, 1.31 + 0.198 * i, -1.21, 4.04, 0.19, 3.19);
  }
  p.box(teak, 0, 3.79, -1.21, 4.45, 0.17, 3.77);
  p.box(timber, 0, 3.9, -1.21, 5.27, 0.15, 4.52);
  p.box(teak, 0, 5.96, -1.21, 1.72, 0.16, 0.29);
  for (const s of sides) {
    for (const back of sides) {
      p.beam(teak, 0.063, [2.68 * s, 3.9, -1.21 + 2.31 * back], [0.71 * s, 5.96, -1.21 + 0.084 * back]);
      p.box(timber, s * 1.99, 2.52, -1.21 + 1.61 * back, 0.164, 2.63, 0.17);
      p.box(teak, s * 2, 3.58, -1.21 + 1.83 * back, 0.13, 0.13, 0.69, -back * 0.72);
    }
    // Deep side shutters and raised window trim.
    p.box(timber, s * 2.05, 2.57, -1.24, 0.122, 1.68, 1.85);
    p.box('#16515a', s * 2.12, 2.57, -1.24, 0.07, 1.5, 1.68);
    for (let i = 0; i < 7; i++) p.box(cane, s * 2.18, 1.98 + i * 0.2, -1.24, 0.17, 0.06, 1.68, 0, 0, -s * 0.36);
    p.box(teak, s * 2.16, 1.7, -1.24, 0.34, 0.1, 2);
    p.box(timber, s * 2.06, 2.98, 0.045, 0.11, 0.15, 0.65, 0, 0, s * 0.18);
    // Sliding doors with transoms, woven panels and a pair of brass pulls.
    const x = s * 1.48;
    p.box('#185858', x, 2.5, 0.423, 0.94, 2.45, 0.074);
    for (let i = 0; i < 11; i++) p.box(accent, x, 1.58 + i * 0.187, 0.76, 0.144, 0.081, 0.23);
    p.box(timber, s * 0.97, 2.5, 0.47, 0.13, 2.58, 0.186);
    p.box('#236779', s * 0.47, 2.41, 0.448, 0.93, 2.28, 0.09);
    p.box('#41999a', s * 0.47, 2.95, 0.504, 0.885, 0.88, 0.036);
    p.box('#68b9b7', s * 0.47, 3.28, 0.526, 0.885, 0.23, 0.027);
    p.box(lamp, s * 0.47, 3.58, 0.49, 0.85, 0.22, 0.08);
    p.box('#ffd079', s * 0.132, 2.27, 0.585, 0.041, 0.32, 0.055);
    p.box(timber, s * 1.79, 3.66, 0.831, 0.045, 0.43, 0.045);
    lantern(p, s * 1.79, 3.3, 0.831);
  }
  for (const y of [1.34, 1.79, 2.5, 3.43]) p.box(teak, 0, y, 0.531, 1.95, 0.072, 0.081);
  p.box(teak, 0, 2.5, 0.524, 0.105, 2.55, 0.15);
  p.box(teak, 0, 1.28, 0.63, 2.07, 0.135, 0.46);
  p.box(timber, 0, 2.44, -2.855, 1.35, 2.4, 0.1);
  p.box(accent, 0, 2.4, -2.93, 1.17, 2.29, 0.092);
  p.box(lamp, 0, 2.85, -2.99, 0.91, 0.86, 0.055);
}

function terrace(p, accent) {
  p.box(timber, 0, 1, 0, 5.29, 0.172, 6.05);
  for (let i = -10; i <= 10; i++) p.box(i % 3 ? '#e6b67e' : '#dca269', 0, 1.148, i * 0.29, 5.3, 0.144, 0.278);
  for (const x of [-2.45, 0, 2.45]) {
    for (const z of [-2.7, 0, 2.7]) {
      p.piece('rod', timber, x, -4.48, z, 0.15, 11.08, 0.15);
      p.piece('rod', teak, x, 0.73, z, 0.184, 0.18, 0.184);
    }
    if (!x) continue;
    p.beam(teak, 0.084, [x, -0.2, 2.7], [x / 2, 1, 2.7]);
    for (const z of [0.4, 1.7, 2.92]) p.box(timber, x, 1.56, z, 0.106, 0.79, 0.106);
    p.box(teak, x, 1.93, 1.64, 0.133, 0.1, 2.73);
    p.box(linen, x, 1.61, 1.67, 0.031, 0.031, 2.52);
    lantern(p, x, 2.14, 2.92);
  }
  // A towel and a rolled pillow on each recliner. Keep the right side
  // clear from the avatar at (1.2, 1.5) all the way to the swim ladder.
  for (const x of [-1.42, -0.33]) {
    for (const d of sides) p.box(timber, x, 1.34, 1.86 + d * 0.67, 0.71, 0.24, 0.114);
    p.box(teak, x, 1.436, 1.87, 0.876, 0.1, 1.86);
    p.box(linen, x, 1.55, 2.19, 0.81, 0.146, 1.23);
    p.box(teak, x, 1.61, 1.29, 0.85, 0.091, 0.744, 0.53);
    p.box(linen, x, 1.72, 1.35, 0.815, 0.165, 0.767, 0.53);
    p.piece('rod', accent, x, 1.984, 1.193, 0.099, 0.676, 0.099, 0, 0, Math.PI / 2);
    p.box(accent, x, 1.641, 2.44, 0.824, 0.044, 0.51);
    for (const d of sides) p.box(linen, x, 1.666, 2.44 + d * 0.168, 0.82, 0.012, 0.046);
  }
  // Planter with a small torch ginger.
  p.piece('rod', teak, -2.094, 1.46, 0.962, 0.226, 0.46, 0.226);
  p.piece('rod', linen, -2.094, 1.672, 0.962, 0.259, 0.092, 0.259);
  for (let i = 0; i < 8; i++) {
    const a = i * 2.4;
    p.piece('gem', i % 2 ? '#258b61' : '#84b73e', -2.094 + Math.sin(a) * 0.193, 1.953, 0.962 + Math.cos(a) * 0.193,
      0.13, 0.505, 0.094, Math.cos(a) * 0.63, 0, -Math.sin(a) * 0.63);
  }
  p.piece('gem', '#ff624f', -2.094, 2.359, 0.96, 0.113, 0.26, 0.14, 0.15);
  for (const x of [1, 1.74]) {
    p.piece('rod', linen, x, 0.784, 3.22, 0.046, 2.39, 0.046);
    p.beam(linen, 0.046, [x, 1.98, 3.22], [x, 1.98, 2.853]);
    p.piece('rod', linen, x, 1.6, 2.853, 0.046, 0.812, 0.046);
  }
  for (let i = 0; i < 5; i++) p.box(cane, 1.37, 0.045 + i * 0.29, 3.22, 0.79, 0.07, 0.157);
  // A moored ring sits beside the ladder, clear of the splash point.
  p.piece('float', '#f95434', -0.69, 0.13, 4.38, 0.57, 0.57, 0.57, Math.PI / 2);
  for (const s of sides) {
    p.piece('rod', linen, -0.69, 0.13, 4.38 + s * 0.563, 0.114, 0.207, 0.114, 0, 0, Math.PI / 2);
    p.piece('rod', linen, -0.69 + s * 0.563, 0.13, 4.38, 0.114, 0.207, 0.114, Math.PI / 2);
  }
}

// Turn each local villa into the pier's common instanced batches. The
// transforms come from the same anchors used by the camera and swimmer.
function framed(batch, frame) {
  const rotation = new T.Quaternion().setFromRotationMatrix(frame);
  const toPier = point => new T.Vector3(...point).applyMatrix4(frame).toArray();
  function piece(shape, color, x, y, z, ...rest) {
    const obj = batch.piece(shape, color, ...toPier([x, y, z]), ...rest);
    obj.quaternion.premultiply(rotation);
  }
  return {
    piece,
    box: (...args) => piece('box', ...args),
    beam: (color, r, a, b) => batch.beam(color, r, toPier(a), toPier(b)),
  };
}

export function createResort(parent, kit) {
  const batch = kit.assembly(parent);
  batch.root.name = 'overwater-villas';
  batch.root.rotation.y = -Math.PI / 4;
  boardwalk(batch);
  const roofs = new T.InstancedMesh(palmThatch(), new T.MeshStandardMaterial({ vertexColors: true }), VILLAS.length);
  roofs.name = 'palm-thatch';
  roofs.castShadow = roofs.receiveShadow = true;
  batch.root.add(roofs);
  const accents = ['#28b5be', '#f17c5a', '#6ca790', '#4582b6', '#d58c46'];
  for (const i of VILLAS.keys()) {
    const { x, z, angle } = villaPoint(i);
    const frame = new T.Matrix4().makeRotationY(angle).setPosition(x - VILLA_ISLAND.x, 0, z - VILLA_ISLAND.z);
    frame.premultiply(new T.Matrix4().makeRotationY(Math.PI / 4));
    roofs.setMatrixAt(i, frame);
    const villa = framed(batch, frame), accent = accents[i % accents.length];
    terrace(villa, accent);
    bungalow(villa, accent);
  }
  return batch.finish();
}
