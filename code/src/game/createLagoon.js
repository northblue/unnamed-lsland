import * as T from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { ISLES, SCALE, TRACK, VILLA_ISLAND, villaPoint, advance, newTrip, command, tripHud, trainAt, groundAt } from './lagoon.js';
import { createIslandView, fireworksView } from './lagoonCamera.js';
import { createLagoonFireworks } from './lagoonFireworks.js';
import { trainCabView } from './lagoonTrain.js';
import { createIsles, createKit, createRailway, createResort } from './lagoonModels.js';
import { createPark, createAquarium, createCraft } from './lagoonActivities.js';
import { createLagoonWater } from './lagoonWater.js';
import { createExplorerModel } from './explorerModel.js';

import { onMainIsland, swimStart, toLagoon } from './lagoonTransit.js';
import { bridgeEntrance, deckHeight, enterBridge } from './stationBridge.js';

const vec = (...v) => new T.Vector3(...v);

// createGame owns the canvas, simulation and clock. Only the outer islands and
// vehicles use atlas coordinates. Render them alongside the real main island.
export function createLagoon({ world, canvas, pins = [], onChange = () => {}, start, islandWater, dayClock, demoLighting,
  mainControls, player, depart, arrive, cameraCommand }) {
  const scene = new T.Group();
  scene.name = 'outer-islands';
  scene.scale.setScalar(1 / SCALE);
  scene.position.set(-ISLES[0].x / SCALE, 0, -ISLES[0].z / SCALE);
  world.add(scene);
  scene.updateMatrixWorld();
  const camera = new T.PerspectiveCamera(47, 1, 0.08, 1500);
  const renderCamera = new T.PerspectiveCamera();
  const controls = new OrbitControls(camera, canvas);
  const islandView = createIslandView(camera, controls);
  controls.maxPolarAngle = 1.54;
  controls.minPolarAngle = 0.012;
  controls.rotateSpeed = 0.74;
  controls.zoomSpeed = 1.35;
  controls.panSpeed = 0.8;
  // Give the amusement park and resort a little fill even at night.
  const fill = new T.HemisphereLight('#b7e4ff', '#c0b395', 1);
  scene.add(fill);
  const kit = createKit(),
    isles = createIsles(scene, kit);
  const train = createRailway(scene, kit);
  const fireworks = createLagoonFireworks();
  scene.add(fireworks.root);
  const water = createLagoonWater(scene, { archipelago:true, islandWater, fireworks });
  const rideIsland = ride => ISLES.find(island => island.rides.includes(ride));
  const park = createPark(isles.roots[rideIsland('wheel').id], kit),
    aquarium = createAquarium(scene, isles.roots[rideIsland('tank').id], kit);
  createResort(isles.roots[VILLA_ISLAND.id], kit);
  const craft = createCraft(scene, kit),
    explorer = createExplorerModel();
  scene.add(explorer.root);
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const state = newTrip();
  let beforeShow = null;
  let down;
  let day = ['villa', 'tank', 'train'].includes(start), clock = 0, main = false;
  mainControls.setActive(false);
  if (demoLighting) dayClock.setPreview(day ? 12 : 21);
  let lastView = '',
    lastHud = '',
    anchor = null,
    stick = { x: 0, z: 0 },
    preset = null,
    prevAngle = 0;
  const keys = new Set();
  const ray = new T.Raycaster(),
    plane = new T.Plane(vec(0, 1, 0), 0);

  const forward = vec(),
    right = vec(),
    up = vec(0, 1, 0);
  const homeBridge = ISLES[0].bridge;
  function nearBridge() {
    return main && bridgeEntrance(homeBridge, toLagoon(player.position), true);
  }
  function tryBridge(dx, dz) {
    if (!nearBridge()) return false;
    if (dx !== undefined && (dx * homeBridge.dx + dz * homeBridge.dz <= 0 ||
      !bridgeEntrance(homeBridge, toLagoon(player.position)))) return false;
    enterBridge(state, homeBridge);
    switchIsland();
    return true;
  }
  function switchIsland(fromWater = false, fromBridge = false, returnView = null) {
    const active = onMainIsland(state);
    if (active === main) return;
    if (active) {
      const view = fromWater || fromBridge ? {
        position: scene.localToWorld(camera.position.clone()),
        target: scene.localToWorld(controls.target.clone()),
      } : null;
      arrive(fromWater ? state : null);
      mainControls.setActive(true, player.position, returnView ?? view);
    } else {
      const view = mainControls.getView();
      mainControls.setActive(false);
      if (state.mode === 'swim' || state.mode === 'bridge') {
        if (state.mode === 'swim') Object.assign(state, swimStart(player.position));
        const offset = view.position.sub(view.target).multiplyScalar(SCALE);
        islandView.resume(vec(state.x, 0.9, state.z), offset);
        lastView = 'explore';
      } else lastView = '';
      depart();
    }
    main = active;
    controls.enabled = !main;
    canvas.parentElement?.focus({preventScroll:true});
    clear();
  }
  function act(action, n) {
    if (action === 'fireworks') {
      if (state.mode !== 'fireworks') {
        command(state, action);
        if (state.mode !== 'fireworks') return;
        const view = main ? mainControls.getView() : lastView ? islandView.getView() : null;
        beforeShow = { hour: dayClock.previewHour, view, aspect: camera.aspect };
        dayClock.setPreview(0);
        switchIsland();
        clear();
      }
      fireworks.restart();
      lastView = '';
      return;
    }
    if (state.mode === 'fireworks') {
      if (action !== 'exit') return;
      command(state, action);
      dayClock.setPreview(beforeShow.hour);
      const previous = beforeShow.aspect === camera.aspect ? beforeShow.view : null;
      switchIsland(false, false, previous);
      lastView = '';
      if (!main && previous) {
        // Restore the previous orbit after reapplying the map/walk zoom limits.
        setCamera(state, 0, true);
        islandView.restore(previous);
      }
      beforeShow = null;
      clear();
      return;
    }
    if (main && ['overhead', 'focus', 'fir','reset'].includes(action)) {
      cameraCommand(action);
      return;
    }
    if (['overhead', 'focus'].includes(action)) {
      preset = action;
      return;
    }
    if (action === 'day') dayClock.setPreview(day ? 21 : 12);
    if (action === 'reset') lastView = '';
    if (action === 'villa' && state.mode === 'walk') dayClock.setPreview(12);
    const fromHomeMap = action === 'swim' && state.mode === 'map' && state.home === 0;
    if (action !== 'day' && action !== 'reset') command(state, action, n);
    if (fromHomeMap) Object.assign(state, swimStart(player.position));
    if (action === 'exit') lastView = '';
    if (action === 'exit' || action === 'map') clear();
    switchIsland();
  }
  if (start === 'villa' || start === 'tank') {
    act('land', rideIsland(start).id);
    act(start);
  } else if (start === 'train') {
    act('train');
  } else if (start === 'main') act('land', 0);
  else if (start === 'fireworks') act('fireworks');
  function resize(aspect) {
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    if (lastView !== 'explore') lastView = '';
  }
  function localPosition(object, result = vec()) {
    return scene.worldToLocal(object.getWorldPosition(result));
  }
  function frameView(target, delta, follow = false, angle = 0) {
    if (lastView !== viewKey) {
      controls.target.copy(target);
      camera.position.copy(target).add(delta);
      controls.minDistance = controls.enablePan ? 2.4 : Math.max(2.3, delta.length() * 0.36);
      controls.maxDistance = controls.enablePan ? 220 * Math.max(1, 1 / camera.aspect) : delta.length() * 1.64;
      controls.update();
    } else if (follow && anchor) {
      camera.position
        .sub(anchor)
        .applyAxisAngle(up, angle - prevAngle)
        .add(target);
      controls.target.copy(target);
      controls.update();
    }
    anchor = target;
    prevAngle = angle;
  }
  let viewKey;
  function setCamera(s, dt, reduce) {
    const { mode, cabin, home } = s;
    const scale = Math.max(1, 0.99 / camera.aspect);
    const portrait = Math.min(scale, 2.3);
    const explore = mode === 'walk' || mode === 'swim' || mode === 'bridge';
    viewKey = explore ? 'explore' : [mode, s.villa, cabin, s.waiting, home].join('/');
    controls.enabled = !cabin;
    if (explore) {
      islandView.update(s, explorer.root.position.y, dt, preset ?? (lastView !== viewKey ? 'reset' : null), reduce);
      preset = null;
    } else {
      controls.enablePan = mode === 'map' || mode === 'villa' || mode === 'tank';
      controls.screenSpacePanning = false;
      controls.maxTargetRadius = TRACK + 12;
      setActivityCamera(s, portrait);
    }
    lastView = viewKey;
    camera.updateMatrixWorld();
    if (mode === 'map')
      ISLES.forEach(({ id, x, z }) => {
        const el = pins[id];
        if (!el) return;
        const p = vec(x, [19, 18.9][id] ?? 9, z).project(camera);
        el.style.left = 50 + 50 * p.x + '%';
        el.style.top = 50 - 50 * p.y + '%';
        el.style.visibility = Math.abs(p.x) > 0.96 || Math.abs(p.y) > 0.98 || Math.abs(p.z) > 1 ? 'hidden' : 'visible';
      });
  }
  function setActivityCamera(s, portrait) {
    const { mode, x, z, cabin, home } = s;
    const island = ISLES[home];
    if (mode === 'fireworks') {
      const { target, offset } = fireworksView(camera.aspect);
      frameView(target, offset);
    } else if (mode === 'map') {
      const dist = Math.max(1.31, 1.49 / camera.aspect);
      frameView(vec(0, 2, 6), vec(0, 58, 97).multiplyScalar(dist));
    } else if (mode === 'train') {
      const { angle } = trainAt(s.time),
        a = s.waiting ? island.angle : angle;
      const sin = Math.sin(a),
        cos = Math.cos(a);
      if (cabin) {
        trainCabView(camera, s.time);
      } else {
        frameView(
          vec(x, 3.15, z),
          vec(sin * 14 - cos * 7, 5.35, cos * 14 + sin * 7).multiplyScalar(Math.max(1, 1.14 / camera.aspect)),
          true,
          a
        );
      }
    } else if (mode === 'wheel' || mode === 'carousel') {
      const wheel = mode === 'wheel',
        p = localPosition(wheel ? park.passenger : park.horse);
      if (wheel) p.y += 0.94;
      const a = wheel ? 0 : park.horse.parent.rotation.y;
      frameView(
        p,
        vec(wheel ? 2.45 : 2, wheel ? 1.15 : 1.28, wheel ? 7.4 : 5)
          .applyAxisAngle(up, a)
          .multiplyScalar(wheel ? Math.max(1, portrait * 0.53) : Math.sqrt(portrait)),
        true,
        a
      );
    } else if (mode === 'bricks') {
      frameView(localPosition(park.board), vec(2.6, 10, 6).multiplyScalar(portrait));
    } else if (mode === 'tank') {
      frameView(vec(island.x, 4.05, island.z), vec(0, 4.25, 15.35).multiplyScalar(Math.max(1, 1.02 / camera.aspect)));
    } else if (mode === 'villa') {
      const pos = villaPoint(s.villa, 0, 1.4);
      const offset = vec(6.5, 7.6, 12.5).applyAxisAngle(up, pos.angle);
      frameView(vec(pos.x, 1.7, pos.z), offset.multiplyScalar(Math.sqrt(portrait)));
    } else if (mode === 'boat' || mode === 'sub') {
      const a = s.cruise,
        sin = Math.sin(a),
        cos = Math.cos(a),
        boat = mode === 'boat';
      const y = boat ? 0 : -s.depth;
      if (cabin) {
        camera.position.set(x + cos * (boat ? 1.73 : 0), y + (boat ? 2.94 : 0.18), z - sin * (boat ? 1.73 : 0));
        camera.lookAt(x - cos * 8 - sin * 2.1, y + (boat ? 1.16 : -1.36), z + sin * 8 - cos * 2.1);
      } else {
        frameView(
          vec(x, y + 0.22, z),
          vec(sin * 5 + cos * 8, boat ? 4.5 : 2.45, cos * 5 - sin * 8).multiplyScalar(Math.sqrt(portrait)),
          true,
          a
        );
      }
    }
  }
  function character(s, t, reduce) {
    const player = explorer.root,
      mode = s.mode;
    const floor = groundAt(s.x, s.z);
    const swimming = mode === 'swim' && floor.island === -1;
    player.visible = !s.cabin && !['map', 'fireworks', 'tank', 'bricks', 'sub'].includes(mode);
    player.rotation.y = s.heading;
    player.position.set(s.x, swimming ? 0.045 : floor.y, s.z);
    if (mode === 'bridge') {
      player.position.y = deckHeight(ISLES[s.home].bridge, s.distance);
    } else if (mode === 'train') {
      player.visible = s.waiting;
      player.position.y = 1.74;
    } else if (mode === 'boat') {
      player.position.y = 1.32;
      player.rotation.y = Math.PI / 2 + s.cruise;
    } else if (mode === 'wheel' || mode === 'carousel') {
      const wheel = mode === 'wheel';
      localPosition(wheel ? park.passenger : park.horse, player.position);
      if (!wheel) player.position.y += 0.02;
      player.rotation.y = wheel ? Math.PI : park.horse.parent.rotation.y + park.horse.rotation.y - Math.PI / 2;
    } else if (mode === 'villa') {
      const p = villaPoint(s.villa, 1.2, 1.5);
      player.position.set(p.x, 1.22, p.z);
      player.rotation.y = p.angle + Math.PI;
    }
    explorer.update(t, { moving: s.moving, diving: swimming, riding: mode === 'carousel', reduceMotion: reduce });
    return swimming;
  }
  function frame(dt, sun, divingUnder) {
    const reduce = motion.matches;
    if (!reduce) clock += dt;
    day = sun >= 0.5;
    fill.intensity = 1.35 - 1.15 * sun;
    const k = keys;
    const lateral =
      stick.x + Number(k.has('KeyD') || k.has('ArrowRight')) - Number(k.has('KeyA') || k.has('ArrowLeft'));
    const along = -stick.z + Number(k.has('KeyW') || k.has('ArrowUp')) - Number(k.has('KeyS') || k.has('ArrowDown'));
    camera.getWorldDirection(forward);
    forward.y = 0;
    forward.normalize();
    right.crossVectors(forward, up);
    const fromWater = state.mode === 'swim';
    const fromBridge = state.mode === 'bridge';
    if (main) state.time += dt;
    else {
      advance(state, dt, lateral * right.x + along * forward.x, lateral * right.z + along * forward.z);
      switchIsland(fromWater, fromBridge);
    }
    const s = state;
    train(s.time, reduce);
    park.update(s, reduce && ['wheel', 'carousel'].includes(s.mode) ? s.time : clock);
    aquarium.update(s, clock);
    for (const [mode, obj] of Object.entries(craft)) {
      obj.visible = mode === s.mode && !(mode === 'sub' && s.cabin);
      if (obj.visible) {
        obj.position.set(s.x, -s.depth + 0.067 * Math.sin(clock * 1.7), s.z);
        obj.rotation.y = s.cruise + Math.PI / 2;
      }
    }
    const swimming = !main && character(s, clock, reduce);
    if (main) explorer.root.visible = false;
    if (!main) {
      setCamera(s, dt, reduce);
      renderCamera.copy(camera, false);
      scene.localToWorld(renderCamera.position);
      renderCamera.updateMatrixWorld();
    }
    isles.update(clock, sun, reduce, s.mode === 'tank' ? s.home : undefined, camera.position);
    const under = main ? divingUnder : camera.position.y < -0.06;
    fireworks.update(dt, sun, reduce, canvas.height);
    water.setSkyVisible(!main);
    water.update(
      clock,
      dt,
      sun,
      camera.aspect,
      under,
      swimming && !reduce ? s : null,
      s.mode !== 'villa' || s.clearWater,
      s.mode === 'fireworks'
    );
    const hud = { ...tripHud(s), day },
      signature = JSON.stringify(hud);
    if (signature !== lastHud) {
      lastHud = signature;
      onChange(hud);
    }
    return main ? null : renderCamera;
  }

  function pointerdown(e) {
    down = !main && e.isPrimary !== false ? { x: e.clientX, y: e.clientY } : null;
  }
  function pointerup(e) {
    if (main || !down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) return;
    down = null;
    const rect = canvas.getBoundingClientRect();
    ray.setFromCamera(
      { x: ((e.clientX - rect.left) * 2) / rect.width - 1, y: 1 - ((e.clientY - rect.top) * 2) / rect.height },
      state.mode === 'bricks' ? renderCamera : camera
    );
    if (state.mode === 'bricks') {
      const hit = ray.intersectObjects(park.pads, false)[0];
      if (hit) act('block', park.pads.indexOf(hit.object));
    } else if (!motion.matches) {
      const hit = ray.ray.intersectPlane(plane, vec());
      if (hit && groundAt(hit.x, hit.z).island === -1) water.stir(hit.x, hit.z);
    }
  }
  function clear() {
    keys.clear();
    stick = { x: 0, z: 0 };
    down = null;
  }
  function keydown(e) {
    if (main || e.ctrlKey || e.metaKey || e.altKey) return;
    if (state.mode === 'bridge' && e.code === 'KeyE' && !e.repeat) {
      e.preventDefault();
      act('train');
      return;
    }
    if (e.code === 'Escape') act(['walk', 'map'].includes(state.mode) ? 'map' : 'exit');
    if (e.code.startsWith('Arrow')) e.preventDefault();
    keys.add(e.code);
  }
  function keyup(e) {
    keys.delete(e.code);
  }
  const listeners = [
    [window, 'keydown', keydown],
    [window, 'keyup', keyup],
    [window, 'blur', clear],
    [document, 'visibilitychange', clear],
    [canvas, 'pointerdown', pointerdown],
    [canvas, 'pointerup', pointerup],
  ];
  listeners.forEach(([o, k, f]) => o.addEventListener(k, f));
  return {
    get main() { return main; },
    frame, resize, nearBridge, tryBridge,
    setAppearance: explorer.setAppearance,
    setAurora: water.setAurora,
    act,
    stick(x, z) {
      stick = { x, z };
    },
    dispose() {
      scene.removeFromParent();
      controls.dispose();
      listeners.forEach(([o, k, f]) => o.removeEventListener(k, f));
      isles.dispose();
      aquarium.dispose();
      fireworks.dispose();
      water.dispose();
      explorer.dispose();

      const resources = new Set();
      scene.traverse((o) => {
        if (o.isInstancedMesh) o.dispose();
        if (o.geometry) resources.add(o.geometry);
        if (o.material) resources.add(o.material);
      });
      resources.forEach((value) => value.dispose());
      kit.dispose();

    },
  };
}
