import * as THREE from 'three';
import { ISLAND, SPAWN, isLand, terrainHeight, activeObstacles, SCENERY_TREES } from './world';
import { buildHut, HUT, placementError, findBuildSpot, hutMaterialsMissing } from './building.js';
import { createIslandPhysics } from './islandPhysics.js';
export { initIslandPhysics } from './islandPhysics.js';
import { isPlayerTrapped, safeRecoveryPosition } from './playerRecovery.js';
import { createLagoon } from './createLagoon.js';
import { createMainIslandCamera } from './mainIslandCamera.js';
import { beachLanding } from './lagoonTransit.js';
import { movement, nearbyAction } from './playerInput.js';
import { createBuildSelection } from './buildSelection.js';
import { isTap } from './waterInteraction.js';
import { createIslandState, validateIslandState } from './islandState.js';
import { createWater } from './water.js';
import { createDayClock, localHour, solarPositionAt } from './dayCycle.js';
import { createJumpState, startJump, stepJump } from './jump.js';
import { createBasketballState, toggleBall, shootBall, stepBasketball, basketballHud, HOOP } from './basketball.js';
import { createDiveState, startDive, endDive, stepDive, changeDiveDepth, toggleDiveAuto, diveHud } from './diving.js';
import { createDiveView } from './diveView.js';
import { createSurfState, startSurf, endSurf, stepSurf, surfHud, surfWaveHeight } from './surfing.js';
import { createSurfView } from './surfView.js';
import { createOrbitWaves } from './orbitWaves.js';
import { createSky } from './sky.js';
import { christmasSite } from './christmasSite.js';
import { createChristmasTree } from './christmasTree.js';
import { createClouds } from './clouds.js';
import { createFishingState, startCast, stepFishing, landFish, isNearShore, CAST_RANGE } from './fishing.js';
import { createFishingView } from './fishingView.js';
import { createTerrain } from './terrain.js';
import { createLighthouse } from './lighthouse.js';
import { createIslandLandmarks } from './islandLandmarks.js';
import { createPets } from './petView.js';
import { createCoastalLife } from './coastalLife.js';
import { createExplorerModel } from './explorerModel.js';
import { explorerPortraits } from './explorerPortraits.js';
import { createVegetation } from './vegetation.js';
import { createParrotView } from './parrotView.js';
import { createBirds } from './birds.js';
import { createShoreWaves } from './shoreWaves.js';
import { createDriftwood, stepDriftwood, nearbyDriftwood, collectDriftwood } from './driftwood.js';
import { createDriftwoodView } from './driftwoodView.js';
import { createPondView } from './pondView.js';
import { transferPondFish } from './pond.js';
import { createAmbience } from './ambience.js';
import { createGatheringState, findNearbyResource, gatherResource, stepTreeGrowth, resourceSnapshot, treeCovered, TREE_GROW_SECONDS } from './gathering.js';

export function createGame(container, onHudChange = () => {}, initialState = createIslandState(), onSnapshot = () => {}, {
  onParrotClick = () => {}, archipelago = {}, detailed = true,
} = {}) {
  const initial = validateIslandState(initialState);
  let islandName = initial.name;
  let paused = false, inputBlocked=false;
  let coastHold = 0;
  const atHome = () => lagoon.main;
  let touchControls = false;
  let nextSnapshotAt = 0;
  let lastSnapshotSignature = JSON.stringify(initial);
  const buildingViews = new Map();
  const gathering = createGatheringState();
  let catches = { ...initial.catches };
  let pond = { ...initial.pond };
  const fishing = createFishingState();
  const jump = createJumpState();
  const basketball = createBasketballState();
  const surfing = createSurfState();
  const diving=createDiveState();let diveFollow=true;
  let surfFollow = true;
  const construction = { buildings: [], fixtures: [] };
  let christmasTree;
  function gameObstacles() {
    return activeObstacles(gathering.resources).concat(construction.fixtures);
  }
  let buildingMode = false;
  let buildNoticeUntil = 0;
  const scene = new THREE.Scene();
  const ambience = createAmbience();
  scene.background = null;
  const sky = createSky(scene);
  const clouds = createClouds(scene);
  const dayClock = createDayClock();
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.6));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.setClearColor('#b8cecd');
  renderer.transmissionResolutionScale = 0.75;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  container.appendChild(renderer.domElement);
  const camera = new THREE.PerspectiveCamera(47, 1, 0.08, 1500);
  camera.position.set(23, 28, 31);
  camera.lookAt(0, 0, 0);
  const cameraControls = createMainIslandCamera(camera, renderer.domElement);
  const ambient = new THREE.HemisphereLight('#f8ffff', '#75977b', 2.5);
  scene.add(ambient);
  const diveLight=new THREE.PointLight('#aee8e3',9,14,1);diveLight.visible=false;scene.add(diveLight);
  const sun = new THREE.DirectionalLight('#fff1d2', 3);
  sun.position.set(-12, 24, 8);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -28, right: 28, top: 28, bottom: -28 });
  sun.shadow.normalBias = 0.04;
  scene.add(sun);
  const moonlight = new THREE.DirectionalLight('#9dbbff', 0.45);
  scene.add(moonlight);
  const fishingView = createFishingView(scene);
  const daySky = new THREE.Color('#f8ffff');
  const nightSky = new THREE.Color('#8eafff');
  const dayGround = new THREE.Color('#75977b');
  const nightGround = new THREE.Color('#33445c');
  const middaySun = new THREE.Color('#fff1d2');
  const sunsetSun = new THREE.Color('#ffad7c');

  const materials = new Map();
  function material(color) {
    if (!materials.has(color)) materials.set(color, new THREE.MeshStandardMaterial({ color, roughness: 1, flatShading: true }));
    return materials.get(color);
  }
  function mesh(geometry, color, x, y, z, parent = scene) {
    const object = new THREE.Mesh(geometry, material(color));
    object.position.set(x, y, z);
    object.castShadow = true;
    object.receiveShadow = true;
    parent.add(object);
    return object;
  }
  function createHut(x, z) {
    const hut = new THREE.Group();
    hut.position.set(x, terrainHeight(x, z), z);
    scene.add(hut);
    mesh(new THREE.BoxGeometry(2.6, 0.2, 2.2), '#b7ac91', 0, -0.04, 0, hut);
    mesh(new THREE.BoxGeometry(2.2, 1.6, 1.8), '#d9bc80', 0, 0.85, 0, hut);
    const roof = mesh(new THREE.ConeGeometry(1.8, 1.05, 4), '#a26951', 0, 2.12, 0, hut);
    roof.rotation.y = Math.PI / 4;
    roof.scale.z = 0.8;
    mesh(new THREE.BoxGeometry(0.48, 1.05, 0.06), '#795743', 0, 0.6, 0.93, hut);
    for (const x of [-0.73, 0.73]) mesh(new THREE.BoxGeometry(0.36, 0.38, 0.06), '#8ab8bf', x, 1.05, 0.93, hut);
    return hut;
  }
  const ghost = createHut(0, 0);
  const ghostMaterial = new THREE.MeshBasicMaterial({ color: '#75bd86', transparent: true, opacity: 0.5, depthWrite: false });
  ghost.traverse((object) => {
    if (object.isMesh) { object.material = ghostMaterial; object.castShadow = false; }
  });
  const footprint = new THREE.Mesh(new THREE.PlaneGeometry(HUT.halfX * 2, HUT.halfZ * 2), ghostMaterial);
  footprint.rotation.x = -Math.PI / 2;
  footprint.position.y = 0.02;
  ghost.add(footprint);
  ghost.visible = false;
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let pointerOnCanvas = false;
  let pointerDown = null;
  let placement = null;
  const buildSelection = createBuildSelection();
  let dragPoint = null;
  let placementReason = 'choose';
  function trackPointer(event) {
    const rect = renderer.domElement.getBoundingClientRect();
    pointer.set((event.clientX - rect.left) / rect.width * 2 - 1, -(event.clientY - rect.top) / rect.height * 2 + 1);
    pointerOnCanvas = event.clientX >= rect.left && event.clientX <= rect.right && event.clientY >= rect.top && event.clientY <= rect.bottom;
  }
  function updateGhost(pinSelection = false) {
    let candidate = null;
    if (buildingMode && pointerOnCanvas) {
      camera.updateMatrixWorld();
      raycaster.setFromCamera(pointer, camera);
      const hit = raycaster.intersectObject(terrain.surface, false)[0];
      if (hit) candidate = { x: hit.point.x, z: hit.point.z };
    }
    if (pinSelection) buildSelection.recommend(candidate);
    placement = buildSelection.update(candidate);
    placementReason = placementError(construction, gathering, placement, player.position);
    ghost.visible = buildingMode && Boolean(placement);
    if (ghost.visible) {
      ghost.position.set(placement.x, terrainHeight(placement.x, placement.z), placement.z);
      ghostMaterial.color.set(placementReason ? '#d97970' : '#75bd86');
    }
  }
  function setBuilding(enabled) {
    if (enabled) { if (surfing.active||diving.active) return; cancelFishing(); if (basketball.phase === 'held') toggleBall(basketball, player.position); }
    const missing = hutMaterialsMissing(gathering);
    // Never trap a player in placement mode before they can afford the recipe.
    if (enabled && (missing.wood || missing.stone)) enabled = false;
    buildingMode = enabled;
    if (enabled) buildSelection.recommend(findBuildSpot(construction, gathering, player.position));
    else buildSelection.reset();
    placement = buildSelection.position;
    cameraControls.setBuilding(enabled);
    clear();
    pointerDown = null;
    ghost.visible = false;
    container.focus({ preventScroll: true });
  }
  function cancelFishing() { Object.assign(fishing, createFishingState()); }
  function landCamera(view) {
    cameraControls.command(touchControls ? 'player' : view, null, player.position);
  }
  function recoverPlayer() {
    if (paused) return false;
    const point=safeRecoveryPosition(construction.buildings,gameObstacles());
    if(!point)return false;
    if(surfing.active||diving.active){Object.assign(surfing,createSurfState());Object.assign(diving,createDiveState());cameraControls.setSurfFollow(false);}
    if(basketball.phase==='held')toggleBall(basketball,player.position);
    cancelFishing();Object.assign(jump,createJumpState());setBuilding(false);clear();
    player.position.set(point.x,terrainHeight(point.x,point.z),point.z);physics.place('player',player.position);landCamera('reset');
    nextSnapshotAt=0;container.focus({preventScroll:true});return true;
  }
  function toggleDiving(){
    if(paused||buildingMode||surfing.active||['waiting','caught'].includes(fishing.phase))return;
    if(diving.active){
      const shore=endDive(diving,construction.buildings,gameObstacles());
      if(shore){cameraControls.setSurfFollow(false);player.position.set(shore.x,terrainHeight(shore.x,shore.z),shore.z);physics.place('player',player.position);landCamera('dive');}
    }else if(startDive(diving,player.position)){
      if(basketball.phase==='held')toggleBall(basketball,player.position);cancelFishing();Object.assign(jump,createJumpState());
      player.position.copy(diving.position);physics.place('player',player.position,false);cameraControls.setSurfFollow(diveFollow,player.position,diving.heading,true);
    }
    clear();container.focus({preventScroll:true});
  }
  function toggleDiveCamera(){if(!diving.active)return;diveFollow=!diveFollow;cameraControls.setSurfFollow(diveFollow,player.position,diving.heading,true);container.focus({preventScroll:true});}
  function toggleSurfing() {
    if(diving.active)return;
    if (paused || buildingMode || ['waiting', 'caught'].includes(fishing.phase)) return;
    if (surfing.active) {
      const shore = endSurf(surfing, construction.buildings, gameObstacles());
      if (shore) { cameraControls.setSurfFollow(false); player.position.set(shore.x, terrainHeight(shore.x, shore.z), shore.z); landCamera('surf'); }
    } else if (startSurf(surfing, player.position, { waveTime: swellTime })) {
      if (basketball.phase === 'held') toggleBall(basketball, player.position);
      cancelFishing(); Object.assign(jump, createJumpState()); cameraControls.command('surf');
      player.position.set(surfing.position.x, water.surfaceHeight(surfing.position.x, surfing.position.z) + 0.32, surfing.position.z);
      if (surfFollow) cameraControls.setSurfFollow(true, player.position, surfing.heading); else cameraControls.command('reset');
    }
    clear(); container.focus({ preventScroll: true });
  }
  function toggleSurfCamera() {
    if (!surfing.active) return;
    surfFollow = !surfFollow; cameraControls.setSurfFollow(surfFollow, player.position, surfing.heading);
    container.focus({ preventScroll: true });
  }
  function toggleBasketball() {
    if (surfing.active||diving.active) return;
    if (paused || buildingMode || ['waiting', 'caught'].includes(fishing.phase)) return;
    if (toggleBall(basketball, player.position)) cancelFishing();
    container.focus({ preventScroll: true });
  }
  function shootBasketball() {
    if (surfing.active||diving.active) return;
    if (paused || buildingMode || ['waiting', 'caught'].includes(fishing.phase)) return;
    const { x, z } = movement(keys, stick);
    if (shootBall(basketball, player.position, { moving: Boolean(x || z), airborne: !jump.grounded })) {
      cancelFishing(); player.rotation.y = Math.atan2(player.position.x - HOOP.x, player.position.z - HOOP.z);
    }
    container.focus({ preventScroll: true });
  }
  function toggleFishing() {
    if (surfing.active||diving.active) return;
    if (paused) return;
    if (basketball.phase === 'held') toggleBall(basketball, player.position);
    if (fishing.phase !== 'idle') cancelFishing();
    else { setBuilding(false); fishing.phase = 'aim'; }
    clear(); container.focus({ preventScroll: true });
  }
  function castFishing(point) {
    if (surfing.active||diving.active) return;
    if (!startCast(fishing, player.position, point)) return;
    clear(); water.splashAt(point.x, point.z);
    player.rotation.y = Math.atan2(player.position.x - point.x, player.position.z - point.z);
  }
  function castNearbyFish() {
    if (surfing.active||diving.active) return;
    if (paused || ['waiting', 'caught'].includes(fishing.phase)) return;
    if (fishing.phase === 'idle') toggleFishing();
    if (!isNearShore(player.position)) { fishing.error = 'shore'; return; }
    const nearby = water.getFish().filter((fish) => Math.hypot(fish.x - player.position.x, fish.z - player.position.z) <= CAST_RANGE);
    if (!nearby.length) { fishing.error = 'noFish'; return; }
    castFishing(nearby[Math.floor(Math.random() * nearby.length)]);
  }
  function pointerdown(event) {
    if (paused || inputBlocked || !atHome()) return;
    // A second finger starts an orbit/zoom gesture, never a tap on the island.
    if (event.isPrimary === false || pointerDown) { pointercancel(); return; }
    trackPointer(event);
    dragPoint = { x: event.clientX, y: event.clientY };
    container.focus({ preventScroll: true });
    if (event.button === 0) {
      if (buildingMode && !touchControls && event.pointerType !== 'touch') buildSelection.beginManual();
      pointerDown = { x: event.clientX, y: event.clientY, id: event.pointerId, moved: false };
    }
  }
  function pointerup(event) {
    if (paused || inputBlocked || !atHome()) return;
    dragPoint = null;
    const down = pointerDown;
    pointerDown = null;
    if (!isTap(down, event)) return;
    trackPointer(event);
    if (!pointerOnCanvas) return;
    if (buildingMode) {
      if (touchControls || event.pointerType === 'touch') updateGhost(true);
      else confirmBuild();
    } else {
      camera.updateMatrixWorld();
      raycaster.setFromCamera(pointer, camera);
      if (fishing.phase !== 'idle') {
        if (fishing.phase === 'waiting' || fishing.phase === 'caught') return;
        const point = water.hitPoint(raycaster);
        castFishing(point);
      } else {
        if(parrot.hit(raycaster)){onParrotClick();return;}
        const driftId = driftView.hit(raycaster);
        if(driftId!==null)salvage(driftId); else water.splash(raycaster);
      }
    }
  }
  function confirmBuild() {
    if (!buildingMode) return;
    updateGhost();
    const result = buildHut(construction, gathering, placement, player.position);
    if (result.building) {
      buildingViews.set(result.building.id, createHut(result.building.x, result.building.z));
      nextSnapshotAt = 0;
      for (const resource of gathering.resources) {
        if (resource.remaining === 0 && Math.abs(resource.x - result.building.x) <= HUT.halfX + resource.radius && Math.abs(resource.z - result.building.z) <= HUT.halfZ + resource.radius) {
          resourceViews.get(resource.id).depleted.visible = false;
        }
      }
      buildNoticeUntil = performance.now() + 3000;
      setBuilding(false);
    }
  }
  function pointermove(event) {
    if (paused || !atHome()) return;
    if (pointerDown && Math.hypot(event.clientX - pointerDown.x, event.clientY - pointerDown.y) > 5) pointerDown.moved = true;
    if (event.buttons && dragPoint) {
      water.kick(event.clientX - dragPoint.x, event.clientY - dragPoint.y);
      dragPoint = { x: event.clientX, y: event.clientY };
    } else {
      dragPoint = null;
      // Keep the recommended spot pinned until an intentional click on the island.
    }
    trackPointer(event);
  }
  function pointerleave() { pointerOnCanvas = false; }
  function pointercancel() { pointerDown = null; dragPoint = null; }
  renderer.domElement.addEventListener('pointermove', pointermove);
  renderer.domElement.addEventListener('pointerdown', pointerdown);
  renderer.domElement.addEventListener('pointerup', pointerup);
  renderer.domElement.addEventListener('pointerleave', pointerleave);
  renderer.domElement.addEventListener('pointercancel', pointercancel);
  const water = createWater(scene, renderer, { archipelago: true });
  const terrain = createTerrain(scene);
  const lighthouse = createLighthouse(scene);
  const landmarks = createIslandLandmarks(scene);
  const surfView = createSurfView(scene), orbitWaves = createOrbitWaves(scene),diveView=createDiveView(scene);
  const dayDiveColor=new THREE.Color('#2c929b'),diveColor=new THREE.Color('#2c929b'),diveFog=new THREE.FogExp2(diveColor,.045);
  const physics = createIslandPhysics();
  const pets = createPets(scene,{physics});
  const coastalLife = createCoastalLife(scene);
  const pondView = createPondView(scene);
  const drifting = createDriftwood();
  const driftView = createDriftwoodView(scene, drifting);
  let salvageNotice = null, salvageNoticeUntil = 0;
  function salvage(id = nearbyDriftwood(drifting, player.position)?.id) {
    if(paused || buildingMode || fishing.phase!=='idle')return;
    const reward=collectDriftwood(drifting,gathering,player.position,id);
    if(reward){salvageNotice=reward;salvageNoticeUntil=performance.now()+2200;nextSnapshotAt=0;}
  }
  const vegetation = createVegetation(scene, [...gathering.resources, ...SCENERY_TREES]);
  const birds = createBirds(scene, () => [...terrain.perches, ...vegetation.perches()]);
  const shoreWaves = createShoreWaves(scene);
  const resourceViews = new Map();
  for (const tree of gathering.resources.filter((resource) => resource.type === 'wood')) {
    const { x, z } = tree;
    const standing = vegetation.views.get(tree.id);
    const stump = mesh(new THREE.CylinderGeometry(0.3, 0.38, 0.35, 8), '#947256', x, 0.65, z);
    mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.025, 8), '#e9c490', 0, 0.18, 0, stump);
    stump.visible = false;
    resourceViews.set(tree.id, { standing, depleted: stump, hitAt: -Infinity });
  }
  const marker = new THREE.Mesh(
    new THREE.RingGeometry(0.7, 0.83, 32),
    new THREE.MeshBasicMaterial({ color: '#fff3ae', side: THREE.DoubleSide, depthWrite: false }),
  );
  marker.rotation.x = -Math.PI / 2;
  marker.visible = false;
  scene.add(marker);
  const playerRing = new THREE.Mesh(
    new THREE.RingGeometry(0.47, 0.56, 32),
    new THREE.MeshBasicMaterial({ color: '#aaffef', side: THREE.DoubleSide, depthWrite: false }),
  );
  playerRing.rotation.x = -Math.PI / 2;
  scene.add(playerRing);
  for (const resource of gathering.resources.filter((node) => node.type === 'stone')) {
    const { x, z, radius } = resource;
    const standing = new THREE.Group();
    standing.position.set(x, 0.52, z);
    scene.add(standing);
    const rock = mesh(new THREE.DodecahedronGeometry(radius, 0), '#9baaaa', 0, radius * 0.4, 0, standing);
    rock.scale.y = 0.8;
    rock.rotation.set(0.2, x, 0.1);
    const rubble = new THREE.Group();
    rubble.position.set(x, 0.52, z);
    scene.add(rubble);
    for (let i = 0; i < 4; i++) {
      const angle = i * Math.PI / 2;
      const piece = mesh(new THREE.DodecahedronGeometry(radius * 0.27), '#9baaaa',
        Math.cos(angle) * radius * 0.45, 0.03, Math.sin(angle) * radius * 0.45, rubble);
      piece.scale.y = 0.5;
    }
    rubble.visible = false;
    resourceViews.set(resource.id, { standing, depleted: rubble, hitAt: -Infinity });
  }
  // Decorative beach pebbles do not block movement.
  for (let i = 0; i < 24; i++) {
    const angle = i * 2.399;
    const x = Math.cos(angle) * (ISLAND.x - 1.1);
    const z = Math.sin(angle) * (ISLAND.z - 1.1);
    mesh(new THREE.DodecahedronGeometry(0.09 + (i % 3) * 0.04), '#e9d19e', x, terrainHeight(x, z), z);
  }

  const playerModel = createExplorerModel();
  let portraits;
  const player = playerModel.root;
  const parrot = createParrotView(scene, playerModel.shoulderPerch);
  const canLandOnShoulder = () => atHome() && jump.grounded && !surfing.active && !diving.active;
  player.position.set(SPAWN.x, 0.52, SPAWN.z);
  scene.add(player);
  physics.addActor('player','player',player.position);

  function getSnapshot() {
    return { version: 1, name: islandName, wood: gathering.wood, stone: gathering.stone, catches: { ...catches }, pond: { ...pond },
      player: diving.active ? { ...diving.shore } : surfing.active ? { ...surfing.shore } : { x: player.position.x, z: player.position.z },
      resources: resourceSnapshot(gathering.resources),
      buildings: construction.buildings.map(({ id, x, z }) => ({ id, type: 'hut', x, z })) };
  }
  function applyState(input) {
    const state = validateIslandState(input);
    if (diving.active) { cameraControls.setSurfFollow(false);cameraControls.command('dive'); }
    Object.assign(diving,createDiveState());
    if (surfing.active) { cameraControls.setSurfFollow(false); cameraControls.command('surf'); }
    Object.assign(surfing, createSurfState());
    islandName = state.name;
    gathering.wood = state.wood; gathering.stone = state.stone;
    catches = { ...state.catches }; pond = { ...state.pond }; cancelFishing();
    for (const resource of gathering.resources) {
      const savedResource=state.resources.find((node)=>node.id===resource.id);
      resource.remaining = savedResource.remaining;
      if(resource.type==='wood') resource.growth=savedResource.growth;
      const view = resourceViews.get(resource.id);
      view.standing.visible = resource.remaining > 0;
      view.depleted.visible = resource.remaining === 0;
    }
    for (const view of buildingViews.values()) {
      view.removeFromParent(); view.traverse((object) => object.geometry?.dispose());
    }
    buildingViews.clear();
    construction.buildings = state.buildings.map((building) => ({ ...building, halfX: HUT.halfX, halfZ: HUT.halfZ }));
    construction.fixtures = christmasSite(construction.buildings);
    christmasTree?.dispose();
    christmasTree = construction.fixtures.length ? createChristmasTree(construction.fixtures) : null;
    if (christmasTree) scene.add(christmasTree.root);
    for (const building of construction.buildings) {
      buildingViews.set(building.id, createHut(building.x, building.z));
      for (const resource of gathering.resources) {
        if (resource.remaining === 0 && Math.abs(resource.x - building.x) <= HUT.halfX + resource.radius && Math.abs(resource.z - building.z) <= HUT.halfZ + resource.radius) resourceViews.get(resource.id).depleted.visible = false;
      }
    }
    const obstacles = gameObstacles();
    const trapped=isPlayerTrapped(state.player,construction.buildings,obstacles);
    const recovered=trapped?safeRecoveryPosition(construction.buildings,obstacles):null;
    const restored=recovered??state.player;
    player.position.set(restored.x,terrainHeight(restored.x,restored.z),restored.z);
    physics.syncStatics(construction.buildings,obstacles);physics.place('player',player.position);
    Object.assign(jump, createJumpState());
    setBuilding(false);
    lastSnapshotSignature = JSON.stringify(recovered ? state : getSnapshot());
  }
  const keys = new Set();
  const pendingInteractions = [];
  let stick = { x: 0, z: 0 };
  function canAct() {
    return atHome() && !paused && !inputBlocked && !buildingMode && !['waiting', 'caught'].includes(fishing.phase);
  }
  function jumpPlayer() {
    if (canAct() && !surfing.active && !diving.active) startJump(jump);
  }
  function interact(expectedAction) {
    if (canAct()) pendingInteractions.push(expectedAction);
  }
  function activityState(target) {
    return {
      bridge: Boolean(lagoon.nearBridge() && !buildingMode && !diving.active && !surfing.active &&
        basketball.phase !== 'held' && fishing.phase === 'idle' && jump.grounded),
      diving: { ...diveHud(diving, player.position), follow: diveFollow },
      surfing: { ...surfHud(surfing, player.position), follow: surfFollow },
      basketball: surfing.active || diving.active ? { visible: false } : basketballHud(basketball, player.position),
      supplies: { nearby: nearbyDriftwood(drifting, player.position)?.kind ?? null },
      target: !buildingMode && target ? { id: target.id, type: target.type, remaining: target.remaining } : null,
    };
  }
  let feedbackUntil = 0;
  let collectedType = null;
  let feedbackSequence = 0;
  let lastHud = '';
  const accepted = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);
  function keydown(e) {
    if (paused||inputBlocked||!atHome()) return;
    if (e.code === 'Escape' && buildingMode) { e.preventDefault(); setBuilding(false); return; }
    if (e.target?.closest?.('input, textarea, select, [contenteditable="true"]') || e.metaKey || e.ctrlKey || e.altKey) return;
    // Clicking a travel or activity button must not disable keyboard movement.
    if (e.target?.closest?.('button') && (e.code === 'Space' || e.code === 'Enter')) return;
    if (diving.active && e.code === 'Escape') { e.preventDefault();toggleDiving();return; }
    if (diving.active && e.code === 'KeyC') { e.preventDefault();keys.add(e.code);return; }
    if (surfing.active && e.code === 'Escape') { e.preventDefault(); toggleSurfing(); return; }
    if (e.code === 'KeyG') { e.preventDefault(); if (!e.repeat) shootBasketball(); return; }
    if (e.code === 'Space') {
      e.preventDefault();
      if (!e.repeat && !keys.has(e.code)) jumpPlayer();
      keys.add(e.code); return;
    }
    if (e.code === 'Escape' && fishing.phase !== 'idle') { e.preventDefault(); cancelFishing(); return; }
    if (e.code === 'KeyF' && !e.repeat) { e.preventDefault(); toggleFishing(); return; }
    if (fishing.phase === 'waiting' || fishing.phase === 'caught') return;
    if (buildingMode) return;
    if (e.code === 'KeyE') {
      e.preventDefault();
      if (!e.repeat && !keys.has(e.code)) interact();
      keys.add(e.code);
    } else if (accepted.has(e.code)) { e.preventDefault(); keys.add(e.code); }
  }
  function keyup(e) { keys.delete(e.code); }
  function clear() { coastHold = 0; keys.clear(); stick = { x: 0, z: 0 }; pendingInteractions.length = 0; pointercancel(); }
  window.addEventListener('keydown', keydown);
  window.addEventListener('keyup', keyup);
  window.addEventListener('blur', clear);
  function visibilitychange() { clear(); previous = performance.now(); ambience.setHidden(document.hidden); }
  document.addEventListener('visibilitychange', visibilitychange);
  function resize() {
    const { width, height } = container.getBoundingClientRect();
    const aspect = width / Math.max(height, 1);
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    cameraControls.resize();
    lagoon.resize(aspect);
    renderer.setSize(width, height);
  }
  const forward = new THREE.Vector3();
  const right = new THREE.Vector3();
  let previous = performance.now();
  let elapsed = 0;
  let waterTime = 0, swellTime = 0;
  applyState(initial);
  function cameraCommand(action) {
    cameraControls.command(action, construction.fixtures[0], player.position, parrot.bird);
    container.focus({ preventScroll: true });
  }
  const lagoon = createLagoon({
    world: scene, canvas: renderer.domElement, islandWater: water, player, dayClock,
    mainControls: cameraControls, cameraCommand, pins: archipelago.pins,
    onChange: archipelago.onChange, start: archipelago.start, demoLighting: archipelago.demoLighting,
    depart() {
      if (basketball.phase === 'held') toggleBall(basketball, player.position);
      setBuilding(false);
      cancelFishing();
      Object.assign(jump, createJumpState());
      player.position.y = terrainHeight(player.position.x, player.position.z);
      clear();
    },
    arrive(fromWater) {
      if (fromWater) {
        const point = beachLanding(fromWater, construction.buildings, gameObstacles());
        if (point) player.position.set(point.x, terrainHeight(point.x, point.z), point.z);
        player.rotation.y = fromWater.heading;
      }
      physics.place('player', player.position);
      clear();
    },
  });
  if (detailed) vegetation.setDetailed(true);
  const observer = new ResizeObserver(resize);
  observer.observe(container);
  resize();
  let travelCamera;
  renderer.setAnimationLoop((now) => {
    const frameSeconds = Math.max(0, (now - previous) / 1000);
    const dt = Math.min(frameSeconds, 0.04);
    previous = now;
    if (!document.hidden) {
      // The clock uses real elapsed seconds even when movement clamps a slow frame.
      const cycle = dayClock.update(frameSeconds, localHour());
      travelCamera = lagoon.frame(Math.min(frameSeconds, 0.08), cycle.daylight, diving.active && camera.position.y < -0.15);
      const home = atHome();
      player.visible = home;
      sky.update(cycle, waterTime, renderer.domElement.clientWidth / Math.max(renderer.domElement.clientHeight, 1), reduceMotion.matches, renderer.domElement.clientHeight,renderer.getPixelRatio());
      ambient.intensity = 0.7 + cycle.daylight * 1.4;
      ambient.color.copy(nightSky).lerp(daySky, cycle.daylight);
      ambient.groundColor.copy(nightGround).lerp(dayGround, cycle.daylight);
      sun.intensity = cycle.daylight * 2.4;
      sun.color.copy(middaySun).lerp(sunsetSun, cycle.twilight);
      const solarPosition = solarPositionAt(cycle);
      sun.position.set(solarPosition.x, solarPosition.y, solarPosition.z);
      moonlight.intensity = (1 - cycle.daylight) * 0.65;
      moonlight.position.set(Math.cos(cycle.angle) * 22, Math.max(6, -cycle.altitude * 24), -12);
      water.setDaylight(cycle.daylight);
      clouds.update(waterTime, cycle.daylight, reduceMotion.matches, cycle.twilight);
      lighthouse.update(waterTime, cycle.daylight, reduceMotion.matches);
      landmarks.update(waterTime, reduceMotion.matches, cycle, dt);
      const obstacles = gameObstacles();
      physics.syncStatics(construction.buildings,obstacles);
      physics.place('player',player.position,home&&!surfing.active&&!diving.active);
      pets.update(paused ? 0 : dt, construction.buildings, gathering.resources, reduceMotion.matches, !home||surfing.active||diving.active?null:player.position, obstacles);
      coastalLife.update(waterTime, reduceMotion.matches);
      waterTime += dt; if (!paused) swellTime += dt;
      water.update(waterTime, dt);
      vegetation.update(waterTime, reduceMotion.matches);
      birds.update(waterTime, cycle.daylight, reduceMotion.matches);
      shoreWaves.update(waterTime, cycle.daylight, reduceMotion.matches);
      // The surf ribbon is local to the board ride on the shared sea.
      orbitWaves.root.visible = surfing.active;
      orbitWaves.update(swellTime, cycle.daylight, reduceMotion.matches);
      ambience.update(waterTime, cycle.daylight);
      pondView.update(pond, waterTime, reduceMotion.matches);
      if (!paused) {
        stepDriftwood(drifting,dt);
        stepTreeGrowth(gathering,frameSeconds,construction.buildings,player.position);
        const fish = stepFishing(fishing, dt, fishing.phase === 'waiting' ? water.getFish() : []);
        if (fish && catches[fish.kind] < 1000000) {
          const caught = water.takeFish(fish.id);
          if (caught && landFish(fishing, caught)) {
            catches[caught.kind] += 1;
            nextSnapshotAt = 0;
            water.splashAt(fishing.point.x, fishing.point.z);
          }
        }
      }
      driftView.update(waterTime,water.surfaceHeight,reduceMotion.matches);
      for(const tree of gathering.resources.filter(r=>r.type==='wood')) {
        const view=resourceViews.get(tree.id), covered=treeCovered(tree,construction.buildings);
        const growing=tree.remaining===0 && (tree.growth??0)>6;
        view.standing.visible=!covered && (tree.remaining>0 || growing);
        view.standing.scale.setScalar(tree.remaining>0 ? 1 : 0.12+0.88*Math.min(1,(tree.growth??0)/TREE_GROW_SECONDS));
        view.depleted.visible=!covered && tree.remaining===0 && !growing;
      }
      if (home) cameraControls.update(dt, reduceMotion.matches);
      camera.getWorldDirection(forward);
      forward.y = 0;
      forward.normalize();
      right.crossVectors(forward, camera.up).normalize();
      const { x, z } = movement(keys, stick);
      const length = Math.hypot(x, z);
      const walking = length && !surfing.active && !diving.active && !buildingMode && !paused && !['waiting', 'caught'].includes(fishing.phase);
      let desiredX=0,desiredZ=0;
      if (walking) {
        const dx = (right.x * x + forward.x * z) / Math.max(1, length);
        const dz = (right.z * x + forward.z * z) / Math.max(1, length);
        desiredX=dx*dt*4;desiredZ=dz*dt*4;
        player.rotation.y = Math.atan2(-dx, -dz);
        elapsed += dt;
      }
      stepJump(jump, paused || surfing.active || diving.active ? 0 : dt);
      if(diving.active){
        stepDive(diving,paused?0:dt,{steer:x,throttle:z,vertical:Number(keys.has('KeyC'))-Number(keys.has('Space')),moveX:right.x*x+forward.x*z,moveZ:right.z*x+forward.z*z});
        player.position.copy(diving.position);player.rotation.y=diving.heading;cameraControls.follow(player.position,diving.heading,dt);
      } else if (surfing.active) {
        stepSurf(surfing, paused ? 0 : dt, { steer: x, throttle: z, waveTime: swellTime });
        player.position.set(surfing.position.x, water.surfaceHeight(surfing.position.x, surfing.position.z) + 0.32 + (reduceMotion.matches ? 0 : surfWaveHeight(surfing.angle, swellTime, surfing.lane)), surfing.position.z);
        player.rotation.y = surfing.heading; cameraControls.follow(player.position, surfing.heading, dt);
      } else if(!paused && home) {
        const next=physics.move('player',player.position,desiredX,desiredZ,{height:jump.height});
        const moved=Math.hypot(next.x-player.position.x,next.z-player.position.z)>.0001;
        player.position.set(next.x,next.y,next.z);
        // A deliberate push past the shoreline starts swimming. Let players
        // stand at the water's edge to fish, pick up supplies and take a board.
        const travelling = walking && !inputBlocked && jump.grounded &&
          fishing.phase === 'idle' && basketball.phase !== 'held';
        const onBridge = travelling && lagoon.tryBridge(desiredX, desiredZ);
        const pushingOut = travelling && !onBridge && !lagoon.nearBridge() &&
          !isLand(next.x + desiredX, next.z + desiredZ, 0.65);
        coastHold = pushingOut ? coastHold + dt : 0;
        if (coastHold > 0.5) lagoon.act('swim');
        if(!moved){desiredX=desiredZ=0;}
      }
      christmasTree?.update(waterTime, cycle.daylight, reduceMotion.matches, player.position);
      surfView.update(surfing, swellTime, water.surfaceHeight, reduceMotion.matches);diveView.update(diving,reduceMotion.matches);
      playerModel.update(diving.active?diving.time:waterTime,{moving:diving.active?diving.moving:Boolean(desiredX||desiredZ),diving:diving.active,surfing:surfing.active,surfLean:surfing.lean,jumping:!jump.grounded,carrying:basketball.phase==='held',shooting:basketball.time<basketball.releaseUntil,fishing:fishing.phase!=='idle',reduceMotion:reduceMotion.matches});
      stepBasketball(basketball, paused ? 0 : dt, player.position, { heading: player.rotation.y, moving: Boolean(walking), airborne: !jump.grounded });
      landmarks.ball.position.set(basketball.ball.x, basketball.ball.y, basketball.ball.z);
      if (!paused && basketball.phase !== 'ground' && !reduceMotion.matches) landmarks.ball.rotation.z += dt * 4;
      fishingView.update(fishing, player.position, waterTime, water.surfaceHeight, reduceMotion.matches, playerModel.gripPosition());
      while (pendingInteractions.length) {
        const expected = pendingInteractions.shift();
        const action = nearbyAction(activityState(findNearbyResource(gathering, player.position)));
        if (!action || (expected && expected !== action)) continue;
        if (action === 'bridge') { lagoon.tryBridge(); continue; }
        if (action === 'dive') { toggleDiving(); continue; }
        if (action === 'surf') { toggleSurfing(); continue; }
        if (action === 'pickup' || action === 'drop') { toggleBasketball(); continue; }
        if (action === 'salvage') { salvage(); continue; }
        const result = gatherResource(gathering, player.position);
        if (result) {
          nextSnapshotAt = 0;
          const view = resourceViews.get(result.resourceId);
          view.hitAt = now;
          view.standing.visible = !result.depleted;
          view.depleted.visible = result.depleted;
          feedbackUntil = now + 1400;
          collectedType = result.type;
          feedbackSequence += 1;
        }
      }
      const target = findNearbyResource(gathering, player.position);
      playerRing.visible = home && touchControls && !diving.active && !surfing.active && !buildingMode;
      if (playerRing.visible) playerRing.position.set(player.position.x, player.position.y - jump.height + 0.025, player.position.z);
      marker.visible = home && !diving.active && !surfing.active && !buildingMode && fishing.phase === 'idle' && Boolean(target);
      if (target) {
        marker.position.set(target.x, terrainHeight(target.x, target.z) + 0.015, target.z);
        marker.material.color.set(target.remaining ? '#fff3ae' : '#b1a68d');
        marker.scale.setScalar((target.radius + 0.3) / 0.83);
      }
      for (const view of resourceViews.values()) {
        const age = (now - view.hitAt) / 1000;
        view.standing.rotation.z = age < 0.4 ? Math.sin(age * 40) * 0.06 * (1 - age / 0.4) : 0;
      }
      parrot.update(swellTime, cycle.daylight, reduceMotion.matches, paused ? 0 : dt, canLandOnShoulder());
      updateGhost();
      const activities = activityState(target);
      const hud = {
        ...activities,
        trackingPlayer: cameraControls.trackingPlayer,
        vegetation: vegetation.detailState,
        parrot: { status: parrot.status(), canLand: canLandOnShoulder() },
        supplies: { ...activities.supplies,
          notice: now<salvageNoticeUntil ? salvageNotice : null,
          growing: gathering.resources.filter(r=>r.type==='wood' && r.remaining===0 && !treeCovered(r,construction.buildings)).length },
        islandName, pond: { ...pond },
        time: { minutes: cycle.minutes, phase: cycle.phase, preview: cycle.preview, dayMinutes: cycle.dayMinutes, night: cycle.daylight < 0.3 },
        fishing: { phase: fishing.phase, nearShore: isNearShore(player.position), error: fishing.error, result: fishing.result, catches: { ...catches } },
        buildingMode,
        placementReason,
        buildings: construction.buildings.length,
        built: now < buildNoticeUntil,
        wood: gathering.wood,
        stone: gathering.stone,
        collected: now < feedbackUntil ? collectedType : null,
        feedbackSequence,
        allDepleted: gathering.resources.every((resource) => resource.remaining === 0),
      };
      if (!paused && now >= nextSnapshotAt) {
        nextSnapshotAt = now + 1000;
        const snapshot = getSnapshot();
        const snapshotSignature = JSON.stringify(snapshot);
        if (snapshotSignature !== lastSnapshotSignature) {
          lastSnapshotSignature = snapshotSignature;
          onSnapshot(snapshot);
        }
      }
      const underwater=travelCamera ? travelCamera.position.y < -0.06 : diving.active&&camera.position.y<-.15;
      diveColor.set('#103f57').lerp(dayDiveColor,cycle.daylight);diveFog.color.copy(diveColor);
      diveLight.visible=underwater && home;diveLight.position.copy(player.position);diveLight.position.y+=1;
      scene.background=underwater?diveColor:null;scene.fog=underwater?diveFog:null;
      sky.setUnderwater(underwater || !home);
      clouds.root.visible = home && !underwater;
      const signature = JSON.stringify(hud);
      // React only receives changes, never an update for every rendered frame.
      if (signature !== lastHud) { lastHud = signature; onHudChange(hud); }
    }
    renderer.render(scene, travelCamera ?? camera);
  });

  return {
    toggleDiving,toggleDiveCamera,changeDiveDepth:amount=>changeDiveDepth(diving,amount),toggleDiveAuto:()=>toggleDiveAuto(diving),
    setInputBlocked: value => { inputBlocked = !!value; clear(); },
    lagoon,
    setAppearance(value) { playerModel.setAppearance(value); lagoon.setAppearance(value); },
    getPortraits: () => portraits ??= explorerPortraits(renderer),
    setStick: value => { if (!value || canAct()) stick = value ?? { x: 0, z: 0 }; },
    jump: jumpPlayer, interact,
    setParrotActivity:activity=>parrot.setActivity(activity),
    directParrot(destination) {
      // The menu blocks movement but its own commands must still work.
      if (paused || !atHome()) return;
      parrot.command(destination, canLandOnShoulder());
      container.focus({ preventScroll: true });
    },
    recoverPlayer, toggleSurfCamera, toggleSurfing, toggleBasketball, shootBasketball,
    setAmbience: (enabled) => ambience.setEnabled(enabled),
    setLanguage:language=>sky.setLanguage(language),
    setAurora(enabled) {
      sky.setAurora(enabled);
      lagoon.setAurora(enabled);
    },
    setTimePreview: (hour) => dayClock.setPreview(hour),
    setDetailedVegetation: vegetation.setDetailed,
    setDayLength: (minutes) => dayClock.setDayLength(minutes, localHour()),
    toggleFishing,
    collectSupplies: () => salvage(),
    transferFish: (kind, direction) => {
      if (paused || !transferPondFish(catches, pond, kind, direction)) return false;
      nextSnapshotAt = 0;
      return true;
    },
    castNearbyFish,
    getSnapshot,
    applyState,
    setPaused: (value) => { paused = value; clear(); if (value) { setBuilding(false); cancelFishing(); } },
    setBuilding,
    confirmBuild,
    suggestBuild: () => { buildSelection.recommend(findBuildSpot(construction, gathering, player.position)); container.focus({ preventScroll: true }); },
    setTouchControls(enabled) {
      if (touchControls === enabled) return;
      touchControls = enabled;
      clear();
    },
    cameraCommand,
    dispose() {
    renderer.setAnimationLoop(null);
    observer.disconnect();
    lagoon.dispose();
    cameraControls.dispose();
    water.dispose();
    terrain.dispose();
    lighthouse.dispose();
    landmarks.dispose(); surfView.dispose(); orbitWaves.dispose();diveView.dispose();
    pets.dispose();physics.dispose();
    coastalLife.dispose();
    pondView.dispose();
    driftView.dispose();
    vegetation.dispose();
    birds.dispose();parrot.dispose();
    shoreWaves.dispose();
    ambience.dispose();
    fishingView.dispose();
    christmasTree?.dispose();
    clouds.dispose();
    sky.dispose();
    playerModel.dispose();
    sun.shadow.dispose();
    renderer.domElement.removeEventListener('pointermove', pointermove);
    renderer.domElement.removeEventListener('pointerdown', pointerdown);
    renderer.domElement.removeEventListener('pointerup', pointerup);
    renderer.domElement.removeEventListener('pointerleave', pointerleave);
    renderer.domElement.removeEventListener('pointercancel', pointercancel);
    window.removeEventListener('keydown', keydown);
    window.removeEventListener('keyup', keyup);
    window.removeEventListener('blur', clear);
    document.removeEventListener('visibilitychange', visibilitychange);
    scene.traverse((object) => object.geometry?.dispose());
    marker.material.dispose();
    playerRing.material.dispose();
    ghostMaterial.dispose();
    materials.forEach((value) => value.dispose());
    renderer.dispose();
    renderer.domElement.remove();
  } };
}
