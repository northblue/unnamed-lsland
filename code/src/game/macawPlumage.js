import * as T from 'three';
import { batch, oval, surface } from './macawSurfaces.js';

const { PI, sin, cos, abs } = Math;
const { smoothstep } = T.MathUtils;
const crimson = new T.Color('#a31032'), scarlet = new T.Color('#ec2530'), coral = new T.Color('#ff6644');

function torso(y, a, lift = 0) {
  const t = (y - 0.09) / 0.53;
  const r = Math.max(0, sin(t * PI)) ** 0.55;
  const width = 0.151 * r + 0.05 * smoothstep(t, 0.62, 1);
  const depth = 0.146 * r + 0.064 * smoothstep(t, 0.63, 1);
  const center = 0.09 - 0.143 * t;
  return [sin(a) * (width + lift), y, center - cos(a) * (depth + lift)];
}

function chestColor(y, a) {
  const light = 0.5 + 0.5 * cos(a);
  return crimson.clone().lerp(scarlet, (0.48 + light * 0.52) * smoothstep(y, 0.1, 0.39))
    .lerp(coral, 0.26 * light * smoothstep(y, 0.32, 0.54));
}

export function mantle(body, material) {
  const parts = [surface(26, 40, (t, u) => {
    const y = 0.09 + 0.53 * t, a = u * PI * 2;
    return [...torso(y, a), chestColor(y, a)];
  }, true)];
  for (const side of [-1, 1]) {
    parts.push(oval(side * 0.061, 0.149, 0.043, 0.047, 0.076, 0.054, '#ac2533'));
  }
  // Follow the belly rather than stacking flat leaves on a sphere. The
  // previous row overhangs each root. Vary the vanes to break up rows.
  for (let row = 0; row < 8; row++) {
    const count = 15 - Math.abs(row - 4);
    for (let i = 0; i < count; i++) {
      const seed = i * 13.81 + row * 7.57;
      const angle = (i + 0.46 * row + 0.08 * sin(seed)) * 2 * PI / count;
      const base = 0.556 - row * 0.049 + 0.011 * sin(seed);
      parts.push(surface(9, 6, (t, u) => {
        const s = 2 * u - 1, y = base - (0.085 + 0.008 * cos(seed)) * t;
        const a = angle + s * PI / count * 1.23 * (1 - t ** 3) ** 0.6 + t * 0.126 * sin(angle);
        const lift = 0.003 + 0.009 * t + 0.0025 * (1 - s * s);
        const tint = chestColor(y, a).multiplyScalar(0.84 + 0.16 * t + 0.06 * cos(seed) + 0.048 * cos(s * 3));
        tint.lerp(coral, t ** 5 * 0.14);
        return [...torso(y, a, lift), tint];
      }));
    }
  }
  batch(body, 'overlapping-body-feathers', parts, material);
}

// The shaft arches away from the feather bed. Rounded coverts overlap
// the narrow, swept primary feathers. Use a dark vane edge and a fine quill.
function vane(parts, start, end, width, from, to, side, round = false) {
  const base = new T.Color(from), tip = new T.Color(to);
  parts.push(surface(round ? 13 : 18, 8, (t, u) => {
    const s = u * 2 - 1, ridge = 1 - s * s;
    const shape = round ? (1 - t ** 3) ** 0.52 : sin(PI * (0.08 + 0.92 * t)) ** 0.68;
    const w = width * s * shape;
    const bend = (0.009 + width * 0.4) * sin(PI * t) + ridge * 0.006;
    const x = start[0] + (end[0] - start[0]) * t;
    const y = start[1] + (end[1] - start[1]) * t;
    const z = start[2] + (end[2] - start[2]) * t;
    const tint = base.clone().lerp(tip, smoothstep(t, 0.28, 1));
    tint.multiplyScalar(0.78 + 0.22 * ridge + 0.11 * Math.exp(-s * s * 120) + 0.035 * sin(t * 43 - abs(s) * 4));
    return side ? [side * (x + bend), y, z + w, tint] : [x + w, y, z + bend, tint];
  }));
}

export function wing(body, material, side) {
  const joint = new T.Group();
  joint.name = side < 0 ? 'macaw-left-wing' : 'macaw-right-wing';
  joint.position.set(side * 0.12, 0.476, 0.006);
  body.add(joint);
  const parts = [oval(side * 0.026, -0.084, 0.032, 0.065, 0.134, 0.098, '#cb1832', 32)];
  for (let i = 0; i < 10; i++) {
    const f = i / 9;
    vane(parts, [0.05, -0.074, -0.068 + 0.178 * f],
      [0.018 - 0.035 * f, -0.338 - 0.157 * f, 0.057 + 0.218 * f], 0.032,
      '#1686d9', '#142975', side);
  }
  const layers = [
    [-0.124, 0.217, 0.098, '#04cadd', '#1553bb'],
    [-0.073, 0.165, 0.102, '#ffa212', '#ffeb50'],
    [-0.018, 0.134, 0.099, '#dc122e', '#ff5030'],
    [ 0.031, 0.102, 0.084, '#df1e2b', '#ff553a'],
  ];
  for (const [y, length, depth, root, tip] of layers) {
    for (let j = 0; j < 8; j++) {
      const s = j / 3.5 - 1;
      const x = (0.093 - 0.039 * s * s) * (y > 0 ? 0.7 : 1);
      const z = 0.025 + s * depth;
      vane(parts, [x - 0.018, y, z],
        [x + 0.008, y - length + 0.043 * s * s + 0.012 * s, z + length * (0.43 + s * 0.08)],
        0.025, root, tip, side, true);
    }
  }
  batch(joint, 'layered-wing-coverts-and-primaries', parts, material);
  return joint;
}

export function tailFan(body, material) {
  const tail = new T.Group();
  tail.name = 'macaw-tail';
  tail.position.set(0, 0.25, 0.142);
  body.add(tail);
  const parts = [];
  for (let i = -3; i <= 3; i++) {
    const length = 0.713 - abs(i) * 0.089;
    vane(parts, [i * 0.016, 0, -0.013 * abs(i)], [i * 0.04, -length, -abs(i) * 0.01],
      0.034, abs(i) < 2 ? '#e32439' : '#139fc6', i ? '#103886' : '#991434', 0);
  }
  batch(tail, 'seven-long-tail-feathers', parts, material);
  return tail;
}
