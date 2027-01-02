import * as THREE from 'three';

// Seconds to bloom, lateral position, height, distance offshore, radius,
// outer petals and inner stars. The central lane stays clear for the fir.
export const BLOOMS = [
  [0,    -16, 21, 26, 8.4, '#ff2556', '#ffbe32'],
  [0.65,  16, 18, 27, 7.8, '#00e5ff', '#e090ff'],
  [2.2,  -12, 15, 28, 5.1, '#ffae26', '#ff5879'],
  [3.3,   13, 23, 26, 8.2, '#bf52ff', '#ffa631'],
  [4.6,  -18, 19, 25, 8.2, '#16ffc4', '#5792ff'],
  [5.6,   20, 14, 24, 5.4, '#ff5167', '#ffe783'],
  [6.7,  -13, 23, 27, 6.9, '#ff71be', '#ffb632'],
  [7.9,   15, 20, 27, 8.3, '#ffb524', '#ff4e32'],
  [9.2,  -19, 16, 24, 6.6, '#6195ff', '#40ffd0'],
  [9.45,  19, 16, 24, 6.6, '#ff3362', '#ffb224'],
  [10.1, -12, 23, 27, 7.3, '#ffb728', '#fff2b7'],
  [10.3,  12, 23, 27, 7.3, '#ffb728', '#fff2b7'],
];
export const SHOW_YAW = 0.55;
// Follow a displaced tree laterally, leaving the launch distance offshore.
export function showCenter(tree) {
  const right = new THREE.Vector3(Math.cos(SHOW_YAW), 0, -Math.sin(SHOW_YAW));
  return tree ? right.multiplyScalar(tree.x * right.x + tree.z * right.z) : new THREE.Vector3();
}

const PERIOD = 13;
const RISE = 1.3;

// One static batch. Each particle and its tail sample the same trajectory
// at successive instants, so even a slow frame cannot break a streak.
function sparks() {
  const centers = [], directions = [], colors = [], timing = [];
  const color = new THREE.Color();
  for (const [beat, x, y, depth, radius, petals, core] of BLOOMS) {
    function point(dx, dy, dz, tint, delay, life, size) {
      centers.push(x, y, -depth);
      directions.push(dx, dy, dz);
      colors.push(...color.set(tint).toArray());
      timing.push(beat, delay, life, size);
    }
    // Negative lifetime marks the rising comet. Zero marks its flash.
    for (let i = 0; i < 58; i++) {
      point(0, 0, 0, i < 3 ? '#fff7cf' : '#ff9b23', i / 100, -1, i ? 0.42 : 1.45);
    }
    point(0, 0, 0, petals, 0, 0, radius * 1.55);
    const count = Math.round(radius * 13);
    for (let i = 0; i < count; i++) {
      // Golden-angle distribution gives a spherical chrysanthemum from every orbit.
      const azimuth = i * 2.39996 + beat;
      const up = (2 * i + 1) / count - 1;
      const ring = Math.sqrt(1 - up * up);
      const seed = Math.sin(i * 71.2 + x);
      const inner = i % 4 === 0;
      const reach = radius * (inner ? .48 : .95) * (1 + .085 * seed);
      const life = (inner ? 1.45 : 2.1) + .32 * seed;
      for (let j = 0; j < 21; j++) {
        point(Math.cos(azimuth) * ring * reach, up * reach, Math.sin(azimuth) * ring * reach,
          inner ? core : petals, j * .023, life, j ? .46 : .93);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(centers, 3));
  geometry.setAttribute('reach', new THREE.Float32BufferAttribute(directions, 3));
  geometry.setAttribute('tint', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('cue', new THREE.Float32BufferAttribute(timing, 4));
  geometry.computeBoundingSphere();
  geometry.boundingSphere.radius += 25;
  return geometry;
}

export function createNewYearFireworks() {
  const uniforms = {clock:{value:0}, intensity:{value:0}, viewport:{value:1}};
  const material = new THREE.ShaderMaterial({
    uniforms, transparent:true, depthWrite:false, blending:THREE.AdditiveBlending, toneMapped:false,
    vertexShader: `
      uniform float clock, intensity, viewport;
      attribute vec3 reach, tint;
      attribute vec4 cue;
      varying vec4 spark;
      void main() {
        float lag = cue.y;
        float life = cue.z;
        float age = mod(clock - cue.x + ${RISE}, ${PERIOD}.0) - ${RISE} - lag;
        vec3 p = position;
        float glow = intensity;
        float size = cue.w;
        if (life < 0.) {
          float t = 1. + age / ${RISE};
          if (t < 0. || age > 0.) { gl_Position = vec4(2., 2., 2., 1.); gl_PointSize = 1.; return; }
          p.y *= t * (1.57 - .57*t);
          p.x *= .72 + .28*t;
          glow *= exp(-lag*5.) * smoothstep(0., .15, t);
        } else {
          if (age < 0. || age > life + .4) { gl_Position = vec4(2., 2., 2., 1.); gl_PointSize = 1.; return; }
          if (life == 0.) {
            glow *= .52 * (1. - smoothstep(.02, .4, age));
          } else {
            p += reach * (1. - exp(-2.22 * age));
            p.y -= 1.95 * age * age;
            p.x += .38 * age * age;
            float glitter = .8 + .2 * sin(19. * age + 21. * reach.y);
            glow *= (1. - smoothstep(.48 * life, life, age)) * glitter;
            glow *= lag == 0. ? 1.65 : .81 * exp(-lag * 4.6);
          }
        }
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
        gl_PointSize = clamp(size * viewport * projectionMatrix[1][1] * .5 / max(gl_Position.w, 1.), 2., 180.);
        spark = vec4(tint, glow);
      }`,
    fragmentShader: `
      varying vec4 spark;
      void main() {
        vec2 d = gl_PointCoord * 2. - 1.;
        float r2 = dot(d,d);
        float core = exp(-22. * r2);
        gl_FragColor = vec4(spark.rgb + vec3(.05 * core * core * core), spark.a * (core + .52 * exp(-4.5*r2)));
        #include <colorspace_fragment>
      }`,
  });
  const root = new THREE.Points(sparks(), material);
  root.name = 'new-year-fireworks';
  root.rotation.y = SHOW_YAW;
  root.visible = false;
  let elapsed = 0;
  return {
    root,
    update(dt, daylight, reducedMotion, viewportHeight) {
      const night = 1 - THREE.MathUtils.smoothstep(daylight, .02, .26);
      root.visible = night > 0;
      if (!root.visible) { elapsed = 0; return; }
      if (!reducedMotion) elapsed = (elapsed + dt) % PERIOD;
      uniforms.clock.value = reducedMotion ? 1.27 : elapsed;
      uniforms.viewport.value = viewportHeight;
      uniforms.intensity.value = night;
    },
    dispose() {
      root.removeFromParent();
      root.geometry.dispose();
      material.dispose();
    },
  };
}
