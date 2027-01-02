import * as THREE from 'three';
import { waterNormalPixels } from './waterDetail.js';
import { createWaterReflection } from './waterReflection.js';
import { createSplashes } from './splashes.js';
import { isOpenWater, rippleHeight, MAX_SPLASHES, RIPPLE_LIFETIME } from './waterInteraction.js';
import { createJelly } from './jelly.js';
import { createReefView } from './reefView.js';
import { createMarineLife } from './marineLife.js';
import { shelfPoint, SEA_ROCKS } from './seabed.js';
import { ISLAND, OCEAN_RADIUS } from './world.js';
import { mainShelfHeight } from './lagoonWater.js';

const RADIUS = OCEAN_RADIUS;
const SURFACE_Y = -0.12;
const BOTTOM_Y = -2.7;

// Only the standalone island has a circular wall, a plinth and a reflected surface.
function createDiorama(group, add, segmentsAround, ringsAcross, waveLighting, reduceMotion, deform) {
  // A small seamless normal texture creates broad, gentle highlights, not geometry waves.
  const size = 256;
  const normalMap = new THREE.DataTexture(waterNormalPixels(size), size, size);
  normalMap.wrapS = normalMap.wrapT = THREE.RepeatWrapping;
  normalMap.magFilter = THREE.LinearFilter;
  normalMap.minFilter = THREE.LinearMipmapLinearFilter;
  normalMap.generateMipmaps = true;
  normalMap.repeat.set(3, 3);
  normalMap.needsUpdate = true;

  const sideMaterial = new THREE.MeshPhysicalMaterial({
    color: '#128b91', transmission: 0, transparent: true, opacity: 0.54,
    depthWrite: false, roughness: 0.28, metalness: 0, clearcoat: 0.08,
  });
  const reflection = createWaterReflection(new THREE.RingGeometry(0, RADIUS, segmentsAround, ringsAcross), normalMap, waveLighting);
  const surface = reflection.surface; surface.position.y = SURFACE_Y; group.add(surface);
  surface.rotation.x = -Math.PI / 2;
  const underside=add(new THREE.RingGeometry(0,RADIUS,128),new THREE.MeshStandardMaterial({color:'#4faeb4',transparent:true,opacity:.3,side:THREE.BackSide,depthWrite:false,normalMap,normalScale:new THREE.Vector2(.15,.15)}),0,SURFACE_Y-.01);
  underside.rotation.x=-Math.PI/2;underside.userData.skipWaterReflection=true;
  const wall = add(new THREE.CylinderGeometry(RADIUS, RADIUS, SURFACE_Y - BOTTOM_Y, segmentsAround, 4, true),
    sideMaterial, 0, (SURFACE_Y + BOTTOM_Y) / 2);
  wall.userData.skipWaterReflection = true;

  const surfaceBase = surface.geometry.attributes.position.array.slice();
  const wallBase = wall.geometry.attributes.position.array.slice();

  // A gently descending shelf reveals sand near the shore, deeper turquoise farther out.
  const segments = 160;
  const rings = 36;
  const positions = [];
  const colors = [];
  const indices = [];
  const shallow = new THREE.Color('#b4cfb5');
  const deep = new THREE.Color('#216a75');
  const color = new THREE.Color();
  for (let row = 0; row <= rings; row++) {
    const t = row / rings;
    for (let col = 0; col <= segments; col++) {
      const angle = col / segments * Math.PI * 2;
      const p = shelfPoint(angle, t);
      positions.push(p.x, p.y, p.z);
      // Keep sand patches broader than the shelf triangles under the float.
      const pattern = Math.sin(p.x * .48 + p.z * .27 + Math.sin(p.z * .39)) * .6
        + Math.cos(p.z * .58 - p.x * .31 + Math.cos(p.x * .44)) * .4;
      color.copy(shallow).lerp(deep, t * 0.85).multiplyScalar(0.96 + pattern * 0.035);
      colors.push(color.r, color.g, color.b);
      if (row < rings && col < segments) {
        const a = row * (segments + 1) + col;
        const b = a + segments + 1;
        indices.push(a, a + 1, b, a + 1, b + 1, b);
      }
    }
  }
  const shelfGeometry = new THREE.BufferGeometry();
  shelfGeometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  shelfGeometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  shelfGeometry.setIndex(indices);
  shelfGeometry.computeVertexNormals();
  const shelf = add(shelfGeometry, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }));
  shelf.receiveShadow = true;

  // A thin circular plinth makes the water thickness easy to read.
  add(new THREE.CylinderGeometry(RADIUS + 0.08, RADIUS - 0.03, 0.3, 160),
    new THREE.MeshStandardMaterial({ color: '#a9b8ad', roughness: 0.8 }), 0, BOTTOM_Y - 0.15);
  const baseRim = add(new THREE.TorusGeometry(RADIUS, 0.045, 6, 160),
    new THREE.MeshStandardMaterial({ color: '#d5d6be', roughness: 0.65 }), 0, BOTTOM_Y - 0.015);
  baseRim.rotation.x = Math.PI / 2;

  return {
    setSurfaceDetail: reflection.setSurfaceDetail,
    hitPoint(raycaster) {
      surface.updateWorldMatrix(true, false);
      return raycaster.intersectObject(surface, false)[0]?.point ?? null;
    },
    update(time, daylight) {
      reflection.update(reduceMotion.matches ? 0 : time, daylight);
      normalMap.offset.set(time * 0.006, time * 0.003);
      const surfacePositions = surface.geometry.attributes.position;
      for (let i = 0; i < surfacePositions.count; i++) {
        const x = surfaceBase[i * 3];
        const z = -surfaceBase[i * 3 + 1];
        surfacePositions.setZ(i, reduceMotion.matches ? 0 : deform(x, z, time));
      }
      surfacePositions.needsUpdate = true;
      surface.geometry.computeVertexNormals();
      const wallPositions = wall.geometry.attributes.position;
      for (let i = 0; i < wallPositions.count; i++) {
        const x = wallBase[i * 3];
        const y = wallBase[i * 3 + 1];
        const z = wallBase[i * 3 + 2];
        const weight = (y + (SURFACE_Y - BOTTOM_Y) / 2) / (SURFACE_Y - BOTTOM_Y);
        wallPositions.setY(i, y + (reduceMotion.matches ? 0 : deform(x, z, time) * weight));
      }
      wallPositions.needsUpdate = true;
      wall.geometry.computeVertexNormals();
    },
    dispose() {
      normalMap.dispose();
      reflection.dispose();
    },
  };
}

// Visual scenery only. Walkable land and construction boundaries stay in world.js.
export function createWater(scene, renderer, {
  archipelago = false, sampleWave, segmentsAround = 128, ringsAcross = 24, waveLighting = false,
  reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)'),
} = {}) {
  const group = new THREE.Group();
  group.name = archipelago ? 'main-island-marine-life' : 'island-water-diorama';
  scene.add(group);
  const materials = new Set();
  function add(geometry, material, x = 0, y = 0, z = 0) {
    const object = new THREE.Mesh(geometry, material);
    object.position.set(x, y, z);
    group.add(object);
    materials.add(material);
    return object;
  }

  const jelly = createJelly();
  const splashes = [];
  const splashView = createSplashes(group, RADIUS);
  let currentTime = 0;
  function deform(x, z, time) {
    const shore = Math.sqrt((x / ISLAND.x) ** 2 + (z / ISLAND.z) ** 2);
    const envelope = THREE.MathUtils.smoothstep(shore, 1, 1.5);
    const { x: jx, z: jz } = jelly.state;
    const radius = Math.hypot(x, z);
    // The preview swaps only the incident waves. Keep shoreline falloff, splashes
    // and the height sampled by floating objects in the same coordinate system.
    const breeze = sampleWave?.(x, z, time) ??
      (Math.sin(x * 0.7 + z * 0.4 - time * 1.2) * 0.045 + Math.sin(z * 1.2 - time * 1.7) * 0.025);
    return envelope * (breeze + rippleHeight(x, z, time, splashes) + (x / RADIUS * jx + z / RADIUS * jz) * 0.85 +
      Math.sin(radius * 1.4 - time * 8) * Math.hypot(jx, jz) * 0.16);
  }

  const diorama = archipelago ? null : createDiorama(group, add, segmentsAround, ringsAcross, waveLighting, reduceMotion, deform);
  function surfaceHeight(x, z) {
    return SURFACE_Y + (reduceMotion.matches ? 0 : deform(x, z, currentTime));
  }
  function hitPoint(raycaster) {
    if (diorama) return diorama.hitPoint(raycaster);
    // Cast on the shared sea in island coordinates, refined at the sampled wave height.
    const { ray } = raycaster;
    if (ray.direction.y >= -1e-6) return null;
    const point = new THREE.Vector3();
    let y = SURFACE_Y;
    for (let i = 0; i < 3; i++) {
      const distance = (y - ray.origin.y) / ray.direction.y;
      if (distance < raycaster.near || distance > raycaster.far) return null;
      ray.at(distance, point);
      if (Math.hypot(point.x, point.z) > RADIUS) return null;
      y = surfaceHeight(point.x, point.z);
    }
    return point;
  }

  // Deterministic underwater stones: decoration, never gatherable obstacles.
  const rockGeometry = new THREE.DodecahedronGeometry(1, 0);
  const rockMaterial = new THREE.MeshStandardMaterial({ color: '#a0b8ac', roughness: 0.95, flatShading: true });
  for (const data of SEA_ROCKS) {
    const {x,y,z,scale,angle,index:i}=data;
    const height = archipelago ? mainShelfHeight(x, z) + scale * .25 : y;
    const rock = add(rockGeometry,rockMaterial,x,height,z);
    rock.scale.set(scale*1.4,scale*.65,scale);rock.rotation.set(i*.3,angle,.15);rock.receiveShadow=true;
  }

  const reef = createReefView(group, archipelago ? mainShelfHeight : undefined);
  const marineLife = createMarineLife(group, RADIUS, { onSplash: (x, z, strength) => splashAt(x, z, strength, false) });
  let daylight = 1;
  function splashAt(x, z, strength = 1, disturb = true) {
    if (!isOpenWater(x, z, RADIUS)) return false;
    if (splashes.length >= MAX_SPLASHES) splashes.shift();
    splashes.push({ x, z, time: currentTime, strength });
    if (disturb && !reduceMotion.matches) jelly.kick(x * 0.7, z * 0.7);
    return true;
  }
  return {
    getFish: () => marineLife.getFish(),
    setSurfaceDetail: (value) => diorama?.setSurfaceDetail(value),
    takeFish: (id) => marineLife.takeFish(id),
    splashAt,
    surfaceHeight,
    setDaylight(value) {
      daylight = value;
    },
    splash(raycaster) {
      const point = hitPoint(raycaster);
      return point ? splashAt(point.x, point.z) : false;
    },
    hitPoint,
    kick(dx, dz) { if (!reduceMotion.matches) jelly.kick(dx, dz); },
    update(time, dt) {
      currentTime = time;
      while (splashes.length && time - splashes[0].time >= RIPPLE_LIFETIME) splashes.shift();
      jelly.update(dt);
      diorama?.update(time, daylight);
      splashView.update(time, splashes, (x, z) => reduceMotion.matches ? 0 : deform(x, z, time), reduceMotion.matches);
      marineLife.update(time, reduceMotion.matches);
      reef.update(time, reduceMotion.matches);
    },
    dispose() {
      splashView.dispose();
      marineLife.dispose();
      reef.dispose();
      group.removeFromParent();
      const geometries = new Set();
      group.traverse((object) => { if (object.geometry) geometries.add(object.geometry); });
      geometries.forEach((geometry) => geometry.dispose());
      materials.forEach((material) => material.dispose());
      diorama?.dispose();
    },
  };
}
