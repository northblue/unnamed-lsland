import * as THREE from 'three';
import { ISLES, TAU } from './lagoon.js';

const PERIOD = 18;
const RISE = 1.45;
const OPENING = 0.65;
const SAMPLES = 24;

const rose = '#ff2758', aqua = '#16eeff', gold = '#ffab25', pearl = '#fff4cc';
const mint = '#15ff97', violet = '#c34fff', orange = '#ff6322';

// Use atlas coordinates. Each island has its own colour, but the three
// launch crews share a clock. The middle pier occupies x=0 behind the park.
function programme() {
  const shells = [];
  for (const { id, x, z } of ISLES) {
    const park = id === 1;
    const side = park ? 0 : Math.sign(x);
    const hue = [rose, gold, aqua][id % 3], accent = [gold, violet, mint][id % 3];
    const offset = park ? 0 : side * 2;
    const shoot = (beat, dx, y, radius, pattern, tint, heart = pearl) => {
      const center = new THREE.Vector3(x + offset + dx, y + (park ? 8 : 4), z - (park ? 21 : 20.5));
      const launchX = park ? (dx < 0 ? -5.4 : 5.4) : x + dx * 0.25;
      const size = radius * (park ? 1.42 : 1.22);
      shells.push({ id, beat, center, launchX, radius: size, pattern, tint: new THREE.Color(tint), heart });
    };
    // Simultaneous opening, a travelling wave, then mirrored golden falls.
    shoot(0, 0, park ? 32 : 26, park ? 13.5 : 11, 'peony', hue, pearl);
    shoot(1.58 + id * 0.32, -side * 7, park ? 26 : 21, 6, 'ring', violet, gold);
    shoot(3.35, side * 4, park ? 33 : 29, 11.5, 'willow', gold, hue);
    shoot(4.85, -side * 6, park ? 28 : 22, 6.7, 'peony', accent);
    // A star over the park, framed by two coloured haloes.
    shoot(6.52, 0, park ? 32 : 26, park ? 14 : 10, park ? 'star' : 'ring', park ? gold : hue, pearl);
    shoot(8.22, -6, park ? 29 : 24, 6.4, 'peony', mint, aqua);
    shoot(8.68, 6, park ? 30 : 25, 6.4, 'peony', rose, gold);
    shoot(10.28, 0, park ? 31 : 27, 11.4, park ? 'ring' : 'star', park ? aqua : gold, pearl);
    // The finale spans three heights, with a last set of suspended gold trails.
    shoot(12.1, -side * 7, park ? 27 : 22, 7.8, 'peony', violet, gold);
    shoot(12.75, side * 6, park ? 35 : 30, 9.5, 'peony', hue);
    shoot(14.14, 0, park ? 33 : 29, park ? 14 : 12.8, 'willow', gold, pearl);
    shoot(14.9, -8, park ? 25 : 21, 6, 'ring', hue, orange);
    shoot(14.9, 8, park ? 25 : 21, 6, 'ring', accent, pearl);
    shoot(15.62, 0, park ? 32 : 26, 9, 'peony', pearl, gold);
  }
  // Duplicate only the opening rockets for the approach to the loop boundary.
  for (const shell of shells.slice()) {
    if (shell.beat === 0) shells.push({ ...shell, beat: PERIOD });
  }
  return shells.sort((a, b) => a.beat - b.beat);
}

// One vertex per ember, one instance per successive sample along its path.
// Only cues in flight are drawn. No per-frame uploads or per-shell draw calls.
function buildTrails(shells) {
  const centers = [], reach = [], colors = [], timing = [];
  const tint = new THREE.Color();
  for (const shell of shells) {
    const { beat, center, launchX, radius, pattern } = shell;
    shell.start = centers.length / 3;
    function spark(x, y, z, color, life, width, trail) {
      centers.push(center.x, center.y, center.z);
      reach.push(x, y, z);
      colors.push(...tint.set(color).toArray());
      timing.push(beat, life, width, trail);
    }
    // Negative life denotes a comet. Zero marks the brief glow at ignition.
    spark(launchX - center.x, 0, 0, gold, -1, 1.2, 0.43);
    spark(0, 0, 0, shell.tint, 0, radius * 1.8, 0);
    const willow = pattern === 'willow';
    const count = pattern === 'star' ? 90 : Math.round(radius * 7);
    for (let i = 0; i < count; i++) {
      const t = i / count;
      const a = t * TAU;
      const jitter = Math.sin(i * 73.2 + center.x);
      let x, y, z;
      if (pattern === 'star') {
        // Even spacing along the ten edges of a five-point star.
        const vertex = Math.floor(t * 10), blend = t * 10 - vertex;
        const angle = vertex * Math.PI / 5, next = angle + Math.PI / 5;
        const r = vertex % 2 ? 0.48 : 1;
        x = Math.sin(angle) * r * (1 - blend) + Math.sin(next) * (1.48 - r) * blend;
        y = Math.cos(angle) * r * (1 - blend) + Math.cos(next) * (1.48 - r) * blend;
        z = Math.sin(a * 5) * 0.13;
      } else if (pattern === 'ring') {
        x = Math.cos(a);
        y = Math.sin(a);
        z = 0.32 * Math.sin(a);
      } else {
        const azimuth = i * 2.39996 + center.x;
        y = willow ? 0.18 + t * 0.78 : 2 * t - 1;
        const ring = Math.sqrt(1 - y * y) * (1 + 0.075 * jitter);
        x = Math.cos(azimuth) * ring;
        z = Math.sin(azimuth) * ring;
      }
      const life = (willow ? 2.86 : 1.92) + jitter * 0.19;
      const trail = willow ? 0.98 : pattern === 'peony' ? 0.68 : 0.3;
      spark(x * radius, y * radius, z * radius, shell.tint, life, 1.07, trail);
      if (i % 3 === 0) {
        const r = radius * 0.43;
        spark(r * Math.cos(a), r * Math.sin(a), r * jitter, shell.heart, 1.44, 0.86, 0.31);
      }
    }
    shell.end = centers.length / 3;
  }
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(centers, 3));
  geometry.setAttribute('reach', new THREE.Float32BufferAttribute(reach, 3));
  geometry.setAttribute('tint', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('cue', new THREE.Float32BufferAttribute(timing, 4));
  const delays = Float32Array.from({ length: SAMPLES }, (_, i) => i / (SAMPLES - 1));
  geometry.setAttribute('delay', new THREE.InstancedBufferAttribute(delays, 1));
  geometry.instanceCount = SAMPLES;
  geometry.computeBoundingSphere();
  geometry.boundingSphere.radius += 36;
  return geometry;
}

const vertexShader = /* glsl */ `
  uniform float clock, intensity, viewport;
  attribute vec3 reach, tint;
  attribute vec4 cue;
  attribute float delay;
  varying vec4 spark;
  void main() {
    float age = clock - cue.x - delay * cue.w;
    float life = cue.y;
    vec3 p = position;
    float glow = intensity;
    float size = cue.z;
    gl_Position = vec4(2., 2., 2., 1.);
    gl_PointSize = 1.;
    if (life < 0.) {
      float t = 1. + age / ${RISE};
      if (t < 0. || age > 0.) return;
      p.y *= t * (1.56 - .56*t);
      p.x += reach.x * (1. - t);
      glow *= exp(-delay*3.) * smoothstep(0., .12, t);
    } else if (life == 0.) {
      if (age < 0. || age > .46 || delay > 0.) return;
      glow *= .52 * (1. - smoothstep(.02, .46, age));
    } else {
      if (age < 0. || age > life) return;
      p += reach * (1. - exp(-2.66 * age));
      p.y -= (life > 2.3 ? 3.06 : 1.87) * age * age;
      p.x += .20 * age * age;
      float flicker = .84 + .16 * sin(15. * age + 17. * reach.y);
      glow *= (1. - smoothstep(.52 * life, life, age)) * flicker;
      glow *= delay == 0. ? 1.5 : .86 * exp(-delay * 3.1);
    }
    if (delay > 0.) size *= .62;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
    float pixels = viewport * projectionMatrix[1][1] * .5 * length(modelMatrix[0].xyz) / max(gl_Position.w, 1.);
    gl_PointSize = clamp(size * pixels, delay == 0. ? 5. : 2.5, life == 0. ? 180. : 30.);
    spark = vec4(tint, glow);
  }`;

const fragmentShader = /* glsl */ `
  varying vec4 spark;
  void main() {
    vec2 d = gl_PointCoord * 2. - 1.;
    float r2 = dot(d,d);
    float core = exp(-20. * r2);
    gl_FragColor = vec4(spark.rgb + vec3(.064 * core * core), spark.a * (core + .53 * exp(-4.8 * r2)));
    #include <colorspace_fragment>
  }`;

export function createLagoonFireworks() {
  const shells = programme();
  const uniforms = { clock: { value: OPENING }, intensity: { value: 0 }, viewport: { value: 1 } };
  const material = new THREE.ShaderMaterial({
    uniforms, vertexShader, fragmentShader, transparent: true, depthWrite: false,
    blending: THREE.AdditiveBlending, toneMapped: false,
  });
  const geometry = buildTrails(shells);
  const root = new THREE.Points(geometry, material);
  root.name = 'lagoon-fireworks';
  root.visible = false;
  // Reuse the same three vectors/colours for the sea shader throughout the show.
  const centers = ISLES.map(() => new THREE.Vector3());
  const glows = ISLES.map(() => new THREE.Color(0));
  const weights = ISLES.map(() => 0);
  let elapsed = OPENING;
  return {
    root, centers, glows,
    restart() { elapsed = OPENING; },
    update(dt, daylight, reducedMotion, viewportHeight) {
      const night = 1 - THREE.MathUtils.smoothstep(daylight, 0.02, 0.26);
      root.visible = night > 0;
      for (const color of glows) color.set(0);
      if (!root.visible) { elapsed = OPENING; return; }
      elapsed = reducedMotion ? OPENING : (elapsed + dt) % PERIOD;
      uniforms.clock.value = elapsed;
      uniforms.viewport.value = viewportHeight;
      uniforms.intensity.value = night;
      weights.fill(0);
      let start = Infinity, end = 0;
      for (const shell of shells) {
        const age = elapsed - shell.beat;
        if (age < -RISE || age > 4) continue;
        start = Math.min(start, shell.start);
        end = shell.end;
        if (age < 0) continue;
        const { id, radius, tint, center } = shell;
        const life = shell.pattern === 'willow' ? 3 : 2;
        const brightness = Math.min(1, radius / 10) * (1 - THREE.MathUtils.smoothstep(age, 0.35, life));
        if (brightness <= 0) continue;
        weights[id] += brightness;
        centers[id].lerp(center, brightness / weights[id]);
        glows[id].r += tint.r * brightness;
        glows[id].g += tint.g * brightness;
        glows[id].b += tint.b * brightness;
      }
      for (const { id } of ISLES) glows[id].multiplyScalar(night / Math.max(1, weights[id] / 1.4));
      geometry.setDrawRange(start, end - start);
    },
    dispose() {
      root.removeFromParent();
      geometry.dispose();
      material.dispose();
    },
  };
}
