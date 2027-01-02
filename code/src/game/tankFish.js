import * as T from 'three';

// Local +X is the snout. The body, fins and eyes share one surface buffer,
// with a pair of relative morph targets for a travelling wave down the spine.
const species = {
  gold:   { height: 0.25, width: 0.112, fin: 0xffa420, rim: 0xfff395, pace: 4.6 },
  blue:   { height: 0.215, width: 0.118, fin: 0x338bff, rim: 0x14225b, pace: 5.1 },
  coral:  { height: 0.202, width: 0.136, fin: 0xff6513, rim: 0x341f32, pace: 5.8 },
  silver: { height: 0.262, width: 0.099, fin: 0x99dbe3, rim: 0x20314e, pace: 4.1 },
};
const templates = new Map();
const tau = Math.PI * 2;
const minX = -0.327, length = 0.89;
const profile = u => 2 * Math.sqrt(u * (1 - u)) * (0.41 + u * 0.89) + 0.118 * (1 - u) ** 3;

function markings(kind, u, v) {
  const mouth = (u - 0.912) / 0.088;
  if (mouth > 0 && Math.abs(v + 0.07 + 0.083 * Math.sin(mouth * Math.PI)) < 0.034)
    return 0x472034;
  if (kind === 'coral') {
    const band = Math.min(Math.abs(u - 0.12 + 0.024 * v) - 0.034,
      Math.abs(u - 0.48 + 0.048 * Math.cos(v * 4) - 0.018 * v) - 0.068,
      Math.abs(u - 0.75 + 0.065 * v * v) - 0.043);
    return band < 0 ? 0xfffaf1 : band < 0.021 ? 0x271b30 : 0xff6415;
  }
  if (kind === 'blue') {
    const oval = ((u - 0.38) / 0.165) ** 2 + ((v - 0.21) / 0.24) ** 2;
    if (u < 0.12 - Math.abs(v) * 0.25) return 0xffd32b;
    if (oval > 1 && (v > 0.24 + 0.34 * Math.sin(4 * u) ||
      (u < 0.66 && Math.abs(v + Math.sin(5 * u) * 0.18) < 0.16))) return 0x171a43;
    return v < -0.48 ? 0x31bafa : 0x265eff;
  }
  if (kind === 'silver') {
    if (Math.abs(u - 0.45 - 0.07 * v) < 0.061 || Math.abs(u - 0.22 - 0.05 * v) < 0.044 ||
        Math.abs(u - 0.82 + 0.056 * v) < 0.041) return 0x1b3250;
    return u + v * 0.14 > 0.74 ? 0xffb235 : 0xe3faff;
  }
  if (u < 0.3 && Math.abs(v - 0.06) < 0.055) return 0xfffafa;
  return v > 0.54 || u > 0.89 ? 0xffb518 : 0xffdf20;
}

// Bake the flanks once for each species. The left margin stays white so
// the other parts can use solid vertex colours on the very same material.
function skin(kind) {
  const w = 256, h = 128;
  const pixels = new Uint8Array(w * h * 4).fill(255);
  for (let y = 0; y < h; y++) {
    const v = 2 * (y + 0.5) / h - 1;
    for (let x = 16; x < w; x++) {
      const u = (x - 16) / (w - 16);
      const color = markings(kind, u, v);
      const row = Math.floor(y / 8);
      const scale = Math.cos(tau * (x / 10 + (row % 2) / 2)) * Math.sin(Math.PI * (y % 8) / 8);
      const gill = Math.abs(u - 0.713 - 0.16 * (v + 0.1) ** 2);
      const fold = gill < 0.011 && v < 0.22 && v > -0.48 ? 0.72 : 1;
      const sheen = (0.96 + 0.045 * scale) * fold;
      const belly = Math.max(0, -v - 0.21) * 0.77;
      const i = 4 * (y * w + x);
      for (let k = 0; k < 3; k++) {
        const channel = (color >> (16 - 8 * k)) & 255;
        pixels[i + k] = Math.min(255, channel * sheen * (1 - belly) + 255 * belly);
      }
    }
  }
  const map = new T.DataTexture(pixels, w, h);
  map.colorSpace = T.SRGBColorSpace;
  map.generateMipmaps = true;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.magFilter = T.LinearFilter;
  map.needsUpdate = true;
  return map;
}

function sculpt(kind, { height, width, fin, rim }) {
  const position = [], color = [], indices = [], uv = [], sway = [], sweep = [];
  const tint = new T.Color();
  function point(x, y, z, paint, brightness = 1, flutter = 0, u = 0, v = 0) {
    position.push(x, y, z);
    uv.push(u, v);
    tint.setHex(paint).multiplyScalar(brightness);
    color.push(tint.r, tint.g, tint.b);
    const tail = Math.max(0, 0.24 - x) / 0.82;
    const bend = 0.138 * tail * tail;
    sway.push(0, 0, bend * Math.cos(tail * 3.4) + flutter);
    sweep.push(0, 0, -bend * Math.sin(tail * 3.4));
  }

  function surface(cols, rows, sample) {
    const base = position.length / 3;
    for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) {
      sample(i / cols, j / rows);
      if (!i || !j) continue;
      const d = base + j * (cols + 1) + i, c = d - 1, b = d - cols - 1, a = b - 1;
      indices.push(a, b, d, a, d, c);
    }
  }

  // A rounded forehead, full cheek, narrow peduncle and a lighter belly.
  surface(32, 20, (a, b) => {
    const u = (1 - Math.cos(a * Math.PI)) / 2, r = profile(u);
    const v = r * Math.cos(tau * b);
    point(minX + length * u, height * v, width * r * Math.sin(-tau * b),
      0xffffff, 1, 0, (16 + 239 * u) / 256, 0.5 + 0.495 * v);
  });

  const angel = kind === 'silver', clown = kind === 'coral';
  const shade = a => 0.83 + 0.17 * Math.cos(tau * a * 9);
  // The caudal fan is rounded on the clownfish and forked on the tangs.
  surface(6, 18, (t, a) => {
    const span = 2 * a - 1;
    const fork = clown ? 0.046 * span ** 2 : 0.045 * (1 - span ** 2);
    const x = -0.27 - t * (0.31 - fork);
    const y = span * (0.028 + (angel ? 0.145 : 0.164) * t);
    const paint = t === 1 || Math.abs(span) === 1 ? rim : kind === 'blue' ? 0xffdc29 : fin;
    point(x, y, 0, paint, shade(a));
  });
  for (const s of [-1, 1]) {
    // Dorsal and anal fins grow directly out of the body contour.
    surface(22, 6, (a, t) => {
      const u = 0.1 + a * 0.68;
      const arch = Math.sin(Math.PI * a);
      const sail = angel ? 0.172 * arch ** 3 : clown ? 0.065 * arch : 0.106 * arch;
      const y = height * profile(u) - 0.028 + t * (0.027 + sail);
      point(minX + length * u - t * arch * (angel ? 0.24 : 0.119), s * y, 0,
        t === 1 ? rim : fin, shade(a));
    });
    // Paired fins sweep outward, with the leading edge planted at the gill.
    surface(5, 10, (t, a) => {
      const arch = Math.sin(a * Math.PI);
      point(0.222 - t * (0.144 + 0.085 * arch), -0.054 + (a - 0.5) * (0.036 + t * 0.093) - t * 0.064,
        s * (width * 0.8 + t * 0.052), t === 1 ? rim : kind === 'blue' ? 0xffdb32 : fin,
        shade(a), s * t * 0.018);
    });

    function oval(x, y, z, rx, ry, rz, paint) {
      surface(12, 8, (a, b) => {
        const r = Math.sin(b * Math.PI);
        point(x + rx * Math.cos(tau * a) * r, y + ry * Math.cos(b * Math.PI),
          z + rz * Math.sin(tau * a) * r, paint);
      });
    }
    const u = 0.827, x = minX + u * length, y = 0.06;
    const z = width * Math.sqrt(profile(u) ** 2 - (y / height) ** 2);
    oval(x, y, s * z, 0.061, 0.064, 0.03, 0xffeeb2);
    oval(x + 0.008, y, s * (z + 0.015), 0.048, 0.052, 0.029, 0x061b30);
    oval(x + 0.024, y + 0.019, s * (z + 0.042), 0.014, 0.014, 0.007, 0xffffff);
  }

  const geometry = new T.BufferGeometry();
  geometry.setIndex(indices);
  geometry.setAttribute('position', new T.Float32BufferAttribute(position, 3));
  geometry.setAttribute('color', new T.Float32BufferAttribute(color, 3));
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geometry.computeVertexNormals();
  geometry.morphTargetsRelative = true;
  geometry.morphAttributes.position = [sway, sweep].map(data => new T.Float32BufferAttribute(data, 3));
  return geometry;
}

export function createTankFish(kind) {
  const shape = species[kind];
  if (!shape) throw new RangeError('Unknown aquarium fish');
  if (!templates.has(kind)) {
    const geometry = sculpt(kind, shape);
    const material = new T.MeshPhongMaterial({ map: skin(kind), vertexColors: true, side: T.DoubleSide,
      shininess: 20, specular: 0x30404c, emissive: 0x04080c });
    templates.set(kind, { geometry, material, users: 0 });
  }
  const template = templates.get(kind);
  template.users++;
  const root = new T.Mesh(template.geometry, template.material);
  root.name = 'tank-fish-' + kind;
  let disposed = false;
  return {
    root,
    update(t) {
      root.morphTargetInfluences[0] = Math.sin(t * shape.pace);
      root.morphTargetInfluences[1] = Math.cos(t * shape.pace);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      root.removeFromParent();
      if (--template.users === 0) {
        templates.delete(kind);
        template.material.map.dispose();
        template.material.dispose();
        template.geometry.dispose();
      }
    },
  };
}
