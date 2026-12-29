import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createTerrain } from '../../game/terrain.js';
import { createWater } from '../../game/water.js';
import { createShoreWaves } from '../../game/shoreWaves.js';
import { createCoastalLife } from '../../game/coastalLife.js';
import { createVegetation } from '../../game/vegetation.js';
import { createLighthouse } from '../../game/lighthouse.js';
import { createExplorerModel } from '../../game/explorerModel.js';
import { createFishingView } from '../../game/fishingView.js';
import { SCENERY_TREES, terrainHeight } from '../../game/world.js';
import { isTap } from '../../game/waterInteraction.js';
import { createPreviewSea } from './previewSea.js';
import { createBuoy } from './buoy.js';

export function mountPreview(canvas, onFps, createSea = createPreviewSea) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#c6e2e1');
  const sun = new THREE.DirectionalLight('#fff1d2', 3);
  sun.position.set(10, 19, -17);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -28, right: 28, top: 28, bottom: -28 });
  sun.shadow.normalBias = 0.04;
  scene.add(sun, new THREE.HemisphereLight('#f8ffff', '#75977b', 2.5));

  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 150);
  const controls = new OrbitControls(camera, canvas);
  controls.enablePan = false;
  controls.minZoom = 0.45;
  controls.maxZoom = 3;
  controls.maxPolarAngle = Math.PI * 0.46;
  controls.target.set(-11.7, 0.35, 17.2);
  camera.position.copy(controls.target).add(new THREE.Vector3(-15, 12, 29));
  controls.update();
  controls.saveState();

  const sea = createSea(renderer);
  // Use one mesh for all models. Reduced motion starts paused in the UI,
  // so the height field can still be inspected without an advancing clock.
  const water = createWater(scene, renderer, {
    sampleWave: sea.sampleWave, segmentsAround: 192, ringsAcross: 48,
    waveLighting: true, reduceMotion: { matches: false },
  });
  const terrain = createTerrain(scene);
  const vegetation = createVegetation(scene, SCENERY_TREES);
  const lighthouse = createLighthouse(scene);
  const shore = createShoreWaves(scene);
  const coast = createCoastalLife(scene);
  const buoy = createBuoy(scene, -10, 21);
  const player = createExplorerModel();
  const fishing = createFishingView(scene);
  const cast = { phase: 'waiting', elapsed: 1, point: { x: -13.3, z: 18.5 } };
  const position = player.root.position;
  position.set(-13.8, terrainHeight(-13.8, 10.6), 10.6);
  player.root.rotation.y = Math.atan2(position.x - cast.point.x, position.z - cast.point.z);
  scene.add(player.root);

  let mode = 'watery', paused = true, time = 4, previous, start, frames = 0;
  function draw(dt = 0) {
    time += dt;
    water.update(time, dt);
    buoy.update(water.surfaceHeight);
    player.update(time, { fishing: true });
    fishing.update(cast, position, time, water.surfaceHeight, false, player.gripPosition());
    vegetation.update(time, false);
    lighthouse.update(time, 1);
    shore.update(time, 1, false);
    coast.update(time);
    renderer.render(scene, camera);
  }

  function frame(now) {
    if (previous === undefined) {
      start = previous = now;
      frames = 0;
    } else {
      frames++;
      if (now - start >= 1000) {
        onFps(mode, Math.round(frames * 1000 / (now - start)));
        start = now;
        frames = 0;
      }
    }
    draw(Math.min((now - previous) / 1000, 0.1));
    previous = now;
  }
  function syncLoop() {
    previous = undefined;
    renderer.setAnimationLoop(paused || document.hidden ? null : frame);
  }
  function resize() {
    const width = canvas.clientWidth, height = canvas.clientHeight;
    if (!width || !height) return;
    const aspect = width / height;
    const halfHeight = Math.max(8.2, 7 / aspect);
    camera.top = halfHeight;
    camera.bottom = -halfHeight;
    camera.right = halfHeight * aspect;
    camera.left = -camera.right;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
    draw();
  }
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  resize();

  const ray = new THREE.Raycaster();
  let down;
  function pointerDown(event) {
    down = event.isPrimary ? { id: event.pointerId, x: event.clientX, y: event.clientY } : null;
  }
  function pointerMove(event) {
    if (down && Math.hypot(event.clientX - down.x, event.clientY - down.y) > 5) down.moved = true;
  }
  function pointerUp(event) {
    if (paused || !isTap(down, event)) return;
    const box = canvas.getBoundingClientRect();
    ray.setFromCamera({
      x: (event.clientX - box.left) / box.width * 2 - 1,
      y: 1 - (event.clientY - box.top) / box.height * 2,
    }, camera);
    const point = water.hitPoint(ray);
    if (point) water.splashAt(point.x, point.z, 1, false);
  }
  function onOrbit() {
    if (paused) renderer.render(scene, camera);
  }
  canvas.addEventListener('pointerdown', pointerDown);
  canvas.addEventListener('pointermove', pointerMove);
  canvas.addEventListener('pointerup', pointerUp);
  controls.addEventListener('change', onOrbit);
  document.addEventListener('visibilitychange', syncLoop);

  return {
    setSurfaceDetail(percent) {
      water.setSurfaceDetail(percent);
      if (paused) renderer.render(scene, camera);
    },
    configure(nextMode, strength, nextPaused, startTime = time) {
      time = startTime;
      mode = nextMode;
      paused = nextPaused;
      sea.configure(mode, strength);
      syncLoop();
      if (paused) draw();
    },
    reset() { controls.reset(); },
    dispose() {
      renderer.setAnimationLoop(null);
      document.removeEventListener('visibilitychange', syncLoop);
      canvas.removeEventListener('pointerdown', pointerDown);
      canvas.removeEventListener('pointermove', pointerMove);
      canvas.removeEventListener('pointerup', pointerUp);
      controls.removeEventListener('change', onOrbit);
      controls.dispose();
      observer.disconnect();
      for (const view of [fishing, player, buoy, coast, shore, lighthouse, vegetation, terrain, water]) view.dispose();
      sea.dispose?.();
      sun.shadow.dispose();
      renderer.dispose();
    },
  };
}
