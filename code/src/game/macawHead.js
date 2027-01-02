import * as T from 'three';
import { batch, oval, surface } from './macawSurfaces.js';

const { sin, cos, PI } = Math;
const { smoothstep, lerp } = T.MathUtils;

// Share the skull surface between the scarlet cap, bare face and rows of
// tiny feather tracks. The ivory cheek follows the jaw around to the bill.
function skull(a, b, lift = 0) {
  const r = cos(b) * (1 + lift);
  return [0.155 * sin(a) * r, 0.061 + 0.147 * sin(b) * (1 + lift), -0.039 - 0.151 * cos(a) * r];
}

function cheek(side, parts) {
  const white = new T.Color('#fff4db'), peach = new T.Color('#efa479');
  parts.push(surface(12, 42, (r, t) => {
    const u = r * cos(t * 2 * PI), v = r * sin(t * 2 * PI);
    const a = 1.036 + 0.855 * u - 0.08 * v;
    const b = 0.021 + 0.65 * v * (1 - 0.2 * u) + 0.102 * u;
    const glow = Math.exp(-4 * ((u - 0.26) ** 2 + (v + 0.55) ** 2));
    return [...skull(side * a, b, 0.017), white.clone().lerp(peach, 0.61 * glow + 0.25 * r ** 5)];
  }, true));
  for (let row = 0; row < 3; row++) {
    const ink = new T.Color(['#a23630', '#c44232', '#da5740'][row]);
    for (let j = 0; j < 5 - row; j++) {
      parts.push(surface(6, 2, (t, u) => {
        const f = (j + 0.86 * t) / (5 - row);
        const a = 0.65 + row * 0.04 + (0.98 - row * 0.14) * f;
        const w = (u - 0.5) * 0.047 * sin(PI * t) ** 0.55;
        const b = -0.173 - row * 0.127 - 0.085 * sin(PI * f) + 0.255 * f + w;
        return [...skull(a * side, b, 0.031), ink];
      }));
    }
  }
}

function makeEye(head, side, { horn, glint }) {
  const eye = new T.Group();
  eye.name = side < 0 ? 'macaw-left-eye' : 'macaw-right-eye';
  const a = side * 0.891;
  eye.position.set(...skull(a, 0.211, -0.005));
  eye.rotation.set(-0.211, PI - a, 0, 'YXZ');
  head.add(eye);
  // A broad amber iris and two highlights stay legible at shoulder scale.
  const parts = [
    oval(0, 0, 0, 0.046, 0.048, 0.012, '#ffc885', 32),
    oval(0, 0, 0.004, 0.043, 0.045, 0.012, '#283344', 32),
    oval(0, 0, 0.009, 0.038, 0.039, 0.011, '#c77a31', 32),
    oval(0, -0.003, 0.012, 0.035, 0.035, 0.011, '#fbb446', 32),
    oval(side * 0.003, 0.003, 0.016, 0.029, 0.031, 0.014, '#121a30', 32),
  ];
  batch(eye, 'iris', parts, horn);
  batch(eye, 'catchlights', [
    oval(-0.008, 0.015, 0.029, 0.009, 0.009, 0.003, '#fffef9', 14),
    oval(0.012, -0.006, 0.028, 0.004, 0.004, 0.002, '#bdeaff', 10),
  ], glint);
  return eye;
}

function bill(head, { horn, feather }) {
  // Cross sections run from the cere down to the inward curling hook.
  // Distinct upper and lower contours keep the bite line thin in profile.
  const bone = new T.Color('#ffe9b2'), honey = new T.Color('#df9153');
  const tip = new T.Color('#242538'), root = new T.Color('#77413c');
  const upper = surface(30, 36, (t, u) => {
    const a = u * PI * 2, v = (cos(a) + 1) / 2;
    const w = 0.080 * (1 - 0.90 * t ** 1.68);
    const y = lerp(0.012 - 0.065 * t ** 5, 0.087 + 0.032 * sin(PI * t) - 0.14 * t ** 3.1, v);
    const z = -0.135 - 0.097 * t - (0.014 + 0.051 * v) * sin(PI * t);
    const tint = honey.clone().lerp(bone, 0.3 + 0.69 * v).lerp(root, 0.52 * (1 - t) ** 8);
    tint.lerp(tip, smoothstep(t + (1 - v) * 0.18, 0.765, 0.921));
    return [sin(a) * w, y, z, tint];
  }, true);
  batch(head, 'hooked-upper-beak', [upper], horn);
  const nares = [];
  for (const side of [-1, 1]) {
    for (const [y, r, color] of [[0.096, 0.010, '#de9553'], [0.098, 0.0065, '#533436']]) {
      nares.push(oval(0, 0, 0, r * 0.75, r * 0.42, r, color, 14)
        .rotateZ(-side * 0.66).translate(side * 0.047, y, -0.208));
    }
  }
  batch(head, 'nares', nares, feather);
  const jaw = new T.Group();
  jaw.name = 'macaw-lower-jaw';
  jaw.position.set(0, 0.008, -0.136);
  const dark = new T.Color('#141523'), slate = new T.Color('#414057');
  const lower = surface(18, 26, (t, u) => {
    const a = u * PI * 2, h = (cos(a) + 1) / 2;
    const size = (1 - t ** 3) ** 0.45;
    const width = (0.062 + 0.009 * sin(PI * t)) * size;
    const y = -0.007 + 0.006 * sin(t * PI) - size * (1 - h) * (0.040 + 0.024 * sin(PI * t));
    return [width * sin(a), y, -0.094 * t, dark.clone().lerp(slate, h * 0.87)];
  }, true);
  batch(jaw, 'lower-mandible', [lower], horn);
  head.add(jaw);
  return jaw;
}

export function macawHead(body, materials) {
  const head = new T.Group();
  head.name = 'macaw-head';
  head.position.set(0, 0.553, -0.044);
  body.add(head);
  const shade = new T.Color('#af1032'), red = new T.Color('#f52d30');
  const coral = new T.Color('#ff7246');
  const parts = [surface(32, 54, (t, u) => {
    const b = PI * (t - 0.5);
    return [...skull(u * 2 * PI, b), shade.clone().lerp(red, smoothstep(t, 0.12, 0.7))];
  }, true)];
  // Swept crown feathers lift off the brow and curl back over the nape.
  for (let i = -2; i <= 2; i++) {
    const lift = 0.052 - Math.abs(i) * 0.015;
    parts.push(surface(18, 12, (t, u) => {
      const a = 2 * PI * u, w = sin(t * PI) ** 0.62;
      const x = i * (0.033 + t * 0.014) + 0.033 * w * sin(a);
      const y = 0.170 - i * i * 0.006 + lift * (t + 0.42 * sin(PI * t)) + 0.024 * w * cos(a);
      return [x, y, -0.122 + (0.189 - i * i * 0.009) * t,
        red.clone().lerp(coral, Math.max(0, t - 0.3) + 0.13 * cos(a))];
    }, true));
  }
  const eyes = [-1, 1].map(side => {
    cheek(side, parts);
    return makeEye(head, side, materials);
  });
  batch(head, 'crown-and-neck-feather-layers', parts, materials.feather);
  const jaw = bill(head, materials);
  return { head, eyes, jaw };
}
