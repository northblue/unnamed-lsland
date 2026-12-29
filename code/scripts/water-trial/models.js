import * as THREE from 'three';
import { createSea } from 'any-sea';
import { LongWaves } from 'swash-swell';
import { OCEAN_RADIUS } from '../../src/game/world.js';
import { createPreviewSea } from '../../src/app/water-preview/previewSea.js';

// Use only upstream LongWaves.set + elevation. The constructor allocates a
// WebGPU uniform buffer for stage(), which the CPU sampler never reads.
export function createSwell() {
  const waves = Object.assign(Object.create(LongWaves.prototype), {
    swell: {}, components: [],
  });
  waves.set({
    height: Math.hypot(0.9, 0.3), period: 3.75, direction: Math.PI / 2 - 0.16,
    spreading: 25, peakedness: 7, regular: 0.9, crossing: Math.PI / 4, youngPeak: 1.15,
  });
  // Swash uses +Z towards the beach. Our buoy sits south of the island.
  return (x, z, t) => waves.elevation(x, -z, t);
}

function createFFT(renderer) {
  if (!renderer.extensions.has('EXT_color_buffer_float')) return null;
  const sky = new THREE.DataTexture(new Uint8Array([160, 210, 255, 255]), 1, 1);
  sky.needsUpdate = true;
  const ocean = createSea({
    renderer, skyMap: sky, sunDir: new THREE.Vector3(0, 1, 0),
    q: new URLSearchParams('wind=7&winddir=-104&chop=0'),
  });
  if (!ocean) { sky.dispose(); return null; }

  // Combine the three displacement cascades on the GPU. A single sync
  // readback keeps the CPU mesh, wall, fishing float and buoy on one field.
  const n = 256, span = 2 * OCEAN_RADIUS + 2;
  const height = new THREE.WebGLRenderTarget(n, n, {
    type: THREE.FloatType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter,
  });
  const pixels = new Float32Array(n * n * 4);
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: { ...ocean.uniforms, span: { value: span } },
    vertexShader: 'varying vec2 coord; void main(){coord=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader: `
      varying vec2 coord;
      uniform sampler2D uDisp0, uDisp1, uDisp2;
      uniform vec4 uLength;
      uniform float span;
      void main(){
        vec2 p=(coord-.5)*span;
        float y=texture2D(uDisp0,p/uLength.x).y + texture2D(uDisp1,p/uLength.y).y + texture2D(uDisp2,p/uLength.z).y;
        gl_FragColor=vec4(y,0.,0.,1.);
      }`,
  }));
  quad.frustumCulled = false;
  let lastTime;
  function refresh(t) {
    const previous = renderer.getRenderTarget();
    try {
      ocean.sim.time = t;
      ocean.update(0, camera.position);
      renderer.setRenderTarget(height);
      renderer.render(quad, camera);
      renderer.readRenderTargetPixels(height, 0, 0, n, n, pixels);
      lastTime = t;
    } finally { renderer.setRenderTarget(previous); }
  }
  return {
    sample(x, z, t) {
      if (lastTime !== t) refresh(t);
      const u = (x / span + 0.5) * n - 0.5, v = (z / span + 0.5) * n - 0.5;
      const i = Math.floor(u), j = Math.floor(v), k = (j * n + i) * 4;
      const a = u - i, b = v - j, l = k + n * 4;
      return (1 - b) * ((1 - a) * pixels[k] + a * pixels[k + 4]) +
        b * ((1 - a) * pixels[l] + a * pixels[l + 4]);
    },
    dispose() {
      height.dispose(); quad.geometry.dispose(); quad.material.dispose(); ocean.dispose(); sky.dispose();
    },
  };
}

// Match the RMS of the incident waves, before the shared shoreline falloff.
// These fixed points and times also detect a silent shader failure (flat water).
export function rms(sample) {
  let sum = 0;
  for (const t of [0, 4, 8, 12]) {
    for (let x = -39; x <= 39; x += 2) for (let z = -39; z <= 39; z += 2) {
      sum += sample(x, z, t) ** 2;
    }
  }
  const value = Math.sqrt(sum / 6400);
  if (!(value > 1e-6 && Number.isFinite(value))) throw Error('Invalid wave field');
  return value;
}

export function createTrial(renderer) {
  const watery = createPreviewSea().sampleWave;
  const target = rms(watery);
  const swash = createSwell();
  const gains = { watery: 1, swash: target / rms(swash) };
  const samples = { watery, swash };
  let fft, mode = 'watery', scale = 1;
  try {
    fft = createFFT(renderer);
    if (fft) {
      gains.any = target / rms(fft.sample);
      samples.any = fft.sample;
    }
  } catch (error) { console.error(error); }
  return {
    gains,
    configure(next, strength) { mode = next; scale = strength * gains[mode]; },
    sampleWave(x, z, t) { return scale * samples[mode](x, z, t); },
    dispose() { fft?.dispose(); },
  };
}
