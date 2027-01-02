import * as THREE from 'three';
import { SHOW_YAW, showCenter } from './newYearFireworks.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { surfCameraTarget, surfCameraZoom, smoothCameraAngle } from './surfCamera.js';
import { DIVE_STATION } from './diving.js';
import { SEA_LEVEL, seabedHeight } from './seabed.js';
import { coastRadius, OCEAN_RADIUS } from './world.js';
import { SURF_STATION } from './surfing.js';
import { LIGHTHOUSE, COURT, SUNFLOWER, PARROT_PERCH, terrainHeight } from './world.js';

export function createCameraControls(camera, canvas) {
  const controls = new OrbitControls(camera, canvas);
  controls.enablePan = false;
  controls.minPolarAngle = 0.28;
  // Allow eye-level and slightly below the waterline, without going under the plinth.
  controls.maxPolarAngle = 1.61;
  controls.minZoom = 0.7;
  controls.maxZoom = 4.8;
  controls.rotateSpeed = 0.65;
  controls.zoomSpeed = 0.8;
  controls.mouseButtons.RIGHT = THREE.MOUSE.ROTATE;
  controls.saveState();
  let diving = false, following = false, dragging = false, lastHeading = 0, relativeYaw = 0.55, followAngle = 0, followPolar = 1.12, followDistance = 36;
  const target = new THREE.Vector3(), offset = new THREE.Vector3(), spherical = new THREE.Spherical();
  function dragStart() { dragging = true; }
  function rememberOrbit() {
    if (following) {
      spherical.setFromVector3(offset.copy(camera.position).sub(controls.target));
      relativeYaw = spherical.theta - lastHeading; followAngle = spherical.theta; followPolar = spherical.phi; followDistance = spherical.radius;
    }
  }
  function dragEnd() { dragging = false; rememberOrbit(); }
  controls.addEventListener('start', dragStart); controls.addEventListener('end', dragEnd);

  let festiveView = null;
  // Keep the explorer in reach on a narrow screen without locking the orbit.
  let explorer = null;
  function centerExplorer() {
    target.set(explorer.x, terrainHeight(explorer.x, explorer.z) + 0.6, explorer.z);
    camera.position.add(offset.copy(target).sub(controls.target));
    controls.target.copy(target);
  }
  function fitFestiveView() {
    const show = festiveView === 'fireworks';
    camera.zoom = Math.min(controls.maxZoom, camera.top / (show ? 24 : 17), camera.right / (show ? 29 : 14.5));
    camera.updateProjectionMatrix();
  }
  function command(action, tree, position, bird) {
    festiveView = null;
    if (action === 'player') {
      if (following || !position) return;
      explorer = position;
      controls.maxZoom = 4.8;
      controls.reset();
      centerExplorer();
      camera.zoom = 3;
      camera.updateProjectionMatrix();
      controls.update();
      return;
    }
    if (action === 'fireworks' || action === 'christmas') {
      if (following || (!tree && action === 'christmas')) return;
      explorer = null;
      festiveView = action;
      controls.maxZoom = 4.8;
      if (action === 'fireworks') {
        controls.target.copy(showCenter(tree)).y = 14;
        camera.position.copy(controls.target).add(offset.set(56 * Math.sin(SHOW_YAW), 11, 56 * Math.cos(SHOW_YAW)));
      } else {
        controls.target.set(tree.x, terrainHeight(tree.x, tree.z) + 11.8, tree.z);
        camera.position.copy(controls.target).add(offset.set(19, 10, 31));
      }
      fitFestiveView();
      controls.update();
      return;
    }
    if (action === 'surf-front' && following) { relativeYaw = 0.55; followPolar = diving ? 1.53 : 1.12; return; }
    if (action === 'reset') {
      explorer = null;
      if (!following) controls.maxZoom = 4.8;
      controls.reset(); return;
    }
    if (action === 'grove' && !following) {
      explorer = null;
      // Look east across the two coastal trees, with the sea behind them.
      controls.maxZoom = 9;
      controls.target.set(16, terrainHeight(16, -2.5) + 1.85, -2.5);
      camera.position.copy(controls.target).add(offset.set(-34, 21, 3));
      camera.zoom = Math.min(controls.maxZoom, camera.top / 4.5, camera.right / 5.5);
      camera.updateProjectionMatrix(); controls.update(); return;
    }
    const landmark = { parrot: { ...PARROT_PERCH, zoom: 4.8, lift: PARROT_PERCH.height+.3 }, dive: { ...DIVE_STATION, zoom: 3.2, lift: .5 }, surf: { ...SURF_STATION, zoom: 3.2, lift: 0.5 }, lighthouse: { ...LIGHTHOUSE, zoom: 2.8, lift: 2.7 }, court: { ...COURT, zoom: 2.9, lift: 0.8 }, garden: { x: SUNFLOWER.x + 3, z: SUNFLOWER.z, zoom: 3.8, lift: 1.5 } }[action];
    if (landmark) {
      explorer = null;
      if (!following) controls.maxZoom = 4.8;
      if (action === 'parrot' && bird) {
        controls.target.copy(bird.position).y += 0.26 * bird.scale.x;
        offset.set(-19, 28, -34).applyQuaternion(bird.quaternion);
      } else {
        controls.target.set(landmark.x, terrainHeight(landmark.x, landmark.z) + landmark.lift, landmark.z);
        offset.set(23, 28, 31);
      }
      camera.position.copy(controls.target).add(offset); camera.zoom = landmark.zoom;
      camera.updateProjectionMatrix(); controls.update(); return;
    }
    if (action === 'in' || action === 'out') {
      camera.zoom = THREE.MathUtils.clamp(camera.zoom * (action === 'in' ? 1.25 : 0.8), controls.minZoom, controls.maxZoom);
      camera.updateProjectionMatrix();
    } else {
      const offset = new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target));
      if (action === 'left') offset.theta -= Math.PI / 6;
      if (action === 'right') offset.theta += Math.PI / 6;
      if (action === 'top') offset.phi = 0.28;
      if (action === 'angled') offset.phi = 0.94;
      if (action === 'side') offset.phi = 1.56;
      camera.position.copy(controls.target).add(new THREE.Vector3().setFromSpherical(offset));
    }
    controls.update();
    if (['left', 'right', 'top', 'angled', 'side'].includes(action)) rememberOrbit();
  }
  return {
    get trackingPlayer() { return Boolean(explorer); },
    update() {
      if (explorer) centerExplorer();
      controls.update();
    },
    resize: () => {
      if (festiveView) fitFestiveView();
      if (following) {
        camera.zoom = diving ? Math.min(20,camera.top/3.6) : surfCameraZoom(camera.top);
        camera.updateProjectionMatrix();
      }
    },
    setSurfFollow(enabled, position, heading = 0, underwater = false) {
      explorer = null;
      festiveView = null;
      diving=underwater;controls.maxPolarAngle=underwater?1.8:1.61;
      following = enabled; controls.maxZoom = enabled ? 20 : 4.8;
      if (!enabled) { command('reset'); return; }
      relativeYaw = 0.55; followAngle = heading + relativeYaw; followPolar = underwater?1.53:1.12; followDistance = underwater?7:36; lastHeading = heading;
      camera.zoom = underwater?Math.min(20,camera.top/3.6):surfCameraZoom(camera.top); camera.updateProjectionMatrix();
      target.copy(surfCameraTarget(position, heading));if(diving)target.y=position.y+.1; controls.target.copy(target);
      camera.position.copy(target).add(offset.setFromSpherical(spherical.set(followDistance, followPolar, followAngle))); controls.update();
    },
    follow(position, heading, dt) {
      if (!following) return;
      lastHeading = heading; target.copy(surfCameraTarget(position, heading));if(diving)target.y=position.y+.1;
      // Translate with the rider, but smooth the vertical swell so the view does not bounce sharply.
      target.y = THREE.MathUtils.lerp(controls.target.y, target.y, 1 - Math.exp(-dt * 4));
      if (dragging) camera.position.add(offset.copy(target).sub(controls.target));
      else {
        followAngle = smoothCameraAngle(followAngle, heading + relativeYaw, dt);
        camera.position.copy(target).add(offset.setFromSpherical(spherical.set(followDistance, followPolar, followAngle)));
      }
      if(diving){
        const angle=Math.atan2(camera.position.z,camera.position.x),radius=Math.hypot(camera.position.x,camera.position.z),safe=Math.max(coastRadius(angle)*1.15+1,Math.min(OCEAN_RADIUS-.8,radius));
        camera.position.x=Math.cos(angle)*safe;camera.position.z=Math.sin(angle)*safe;
        camera.position.y=Math.max(seabedHeight(camera.position.x,camera.position.z)+.25,Math.min(SEA_LEVEL-.25,camera.position.y));
      }
      controls.target.copy(target); controls.update();
    },
    setBuilding: (enabled) => { controls.mouseButtons.LEFT = enabled ? null : THREE.MOUSE.ROTATE; },
    command,
    dispose: () => { controls.removeEventListener('start', dragStart); controls.removeEventListener('end', dragEnd); controls.dispose(); },
  };
}
