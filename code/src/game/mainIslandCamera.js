import { MathUtils, MOUSE, Spherical, Vector3 } from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { ISLES, SCALE } from './lagoon.js';
import { COURT, LIGHTHOUSE, OCEAN_RADIUS, SUNFLOWER, coastRadius, isLand, terrainHeight } from './world.js';
import { DIVE_STATION } from './diving.js';
import { SURF_STATION } from './surfing.js';
import { SEA_LEVEL, seabedHeight } from './seabed.js';
import { smoothCameraAngle, surfCameraTarget } from './surfCamera.js';

// Landmark offsets are in the original island's metres, as are the player and raycasts.
const landmarks = {
  lighthouse: [LIGHTHOUSE, 2.7, [9, 8, 14]],
  dive: [DIVE_STATION, 0.5, [4, 6, 10]],
  surf: [SURF_STATION, 0.5, [8, 6, 7]],
  garden: [SUNFLOWER, 1.5, [3, 6, 10]],
  court: [COURT, 0.8, [6, 10, 14]],
  grove: [{ x: 16, z: -2.5 }, 1.85, [-10, 6, 1]],
};

export function createMainIslandCamera(camera, canvas) {
  const orbit = new OrbitControls(camera, canvas);
  orbit.enabled = false;
  orbit.rotateSpeed = 0.74;
  orbit.zoomSpeed = 1.35;
  orbit.panSpeed = 0.8;
  orbit.minPolarAngle = 0.012;
  orbit.cursor.set(-ISLES[0].x / SCALE, 0, -ISLES[0].z / SCALE);

  const offset = new Vector3(), target = new Vector3(), lastTarget = new Vector3();
  const lastPlayer = new Vector3(), angles = new Spherical();
  let player, tracking = false, panned = false, preset, fixture;
  let ride = null, chat = null, dragging = false;
  const portrait = () => 1 / Math.max(0.38, Math.min(1, camera.aspect));

  function remember() {
    lastTarget.copy(orbit.target);
    if (player) lastPlayer.copy(player);
  }

  function place(center, delta) {
    orbit.target.copy(center);
    camera.position.copy(center).add(delta);
    orbit.update();
    remember();
  }

  function limits() {
    orbit.enablePan = !ride && !chat;
    // A shoulder-sized bird needs a closer lens than a normal walking orbit.
    orbit.minDistance = chat ? 1.1 : 2.4 / SCALE;
    // A diver can swim beyond the map's pan boundary on the far coast.
    orbit.maxTargetRadius = ride ? Infinity : 65 / SCALE;
    orbit.maxDistance = 220 * portrait() / SCALE;
    orbit.maxPolarAngle = ride?.diving ? 1.8 : 1.54;
  }

  function groundTarget() {
    return target.set(player.x, terrainHeight(player.x, player.z) + 0.9, player.z);
  }

  function frameParrot(bird, dt = 0) {
    // The perch sticks out over a steep drop. Aim at the bird's chest,
    // including when it perches on the explorer's left shoulder.
    target.copy(bird.position).y += 0.28 * bird.scale.x;
    if (chat?.manual) offset.subVectors(camera.position, orbit.target);
    else {
      // At the tree look past the trunk, not straight down the branch.
      const yaw = bird.rotation.y + Math.PI + (bird.scale.x > 0.9 ? 0.93 : 0.52);
      const angle = dt ? smoothCameraAngle(orbit.getAzimuthalAngle(), yaw, dt) : yaw;
      const distance = (chat?.stacked ? 4.1 : 2.65) * bird.scale.x;
      offset.set(Math.sin(angle), 0.46, Math.cos(angle)).multiplyScalar(distance);
    }
    place(target, offset);
  }

  function fitChat() {
    // Match the bottom sheet / side panel in touchControls.css without
    // changing the orbit's centre or the angle on the macaw.
    const width = canvas.parentElement?.clientWidth || canvas.clientWidth;
    if (!width || !camera.aspect) return;
    const height = width / camera.aspect;
    chat.stacked = width <= 500 || (width <= 660 && camera.aspect <= 1);
    camera.setViewOffset(width, height, chat.stacked ? 0 : Math.min(210, width * 0.33), chat.stacked ? height * 0.33 : 0, width, height);
  }

  function endChat() {
    if (!chat) return;
    camera.clearViewOffset();
    place(chat.target, offset.subVectors(chat.position, chat.target));
    if (preset && chat.aspect !== camera.aspect) frame(preset, fixture);
    chat = null;
    limits();
  }

  function frame(action, tree) {
    preset = action;
    fixture = tree;
    tracking = false;
    panned = false;
    const fit = portrait();
    if (action === 'reset') {
      // The zoomed-out sports view also needs the outer surf and dive routes.
      const wide = player && !isLand(player.x, player.z);
      place(target.set(0, 5 / SCALE, 0), offset.set(7, 21, 41).multiplyScalar((wide ? 2.25 : 1) * fit / SCALE));
    } else if (action === 'overhead') {
      place(target.set(0, 0.8 / SCALE, 0), offset.set(0, 60, 1.5).multiplyScalar(fit / SCALE));
    } else if (action === 'player' || action === 'focus') {
      tracking = true;
      const yaw = orbit.getAzimuthalAngle();
      place(groundTarget(), offset.set(11 * Math.sin(yaw), 7, 11 * Math.cos(yaw)).multiplyScalar(Math.sqrt(fit) / SCALE));
    } else if (action === 'christmas' || action === 'fir') {
      target.set(tree.x, terrainHeight(tree.x, tree.z) + 11, tree.z);
      place(target, offset.set(12, 7, 25).multiplyScalar(Math.max(1, 0.68 * fit) / SCALE));
    } else {
      const [{ x, z }, lift, direction] = landmarks[action];
      place(target.set(x, terrainHeight(x, z) + lift, z), offset.fromArray(direction).multiplyScalar(Math.sqrt(fit)));
    }
  }

  function setActive(active, position, view) {
    endChat();
    orbit.enabled = active;
    player = position;
    ride = null;
    dragging = tracking = panned = false;
    preset = null;
    if (!active) return;
    limits();
    if (view) {
      tracking = view.tracking ?? false;
      panned = view.panned ?? false;
      place(view.target, offset.subVectors(view.position, view.target));
    } else {
      frame('reset');
    }
  }

  function update(dt = 1 / 60, reducedMotion = false) {
    if (!orbit.enabled || ride || !player) return;
    if (chat) return frameParrot(chat.bird, reducedMotion ? 0 : dt);
    // A pan deliberately releases the explorer. Orbiting and pinching leave
    // the target still, so walking keeps the chosen angle and distance.
    if (lastTarget.distanceToSquared(orbit.target) > 1e-8) {
      tracking = false;
      panned = true;
      const y = MathUtils.clamp(orbit.target.y, 0.5, 24 / SCALE);
      camera.position.y += y - orbit.target.y;
      orbit.target.y = y;
    }
    if (!panned && Math.hypot(player.x - lastPlayer.x, player.z - lastPlayer.z) > 0.0001 && isLand(player.x, player.z)) {
      tracking = true;
      preset = null;
    }
    if (tracking) {
      offset.subVectors(groundTarget(), orbit.target);
      if (!reducedMotion) offset.multiplyScalar(1 - Math.exp(-6 * dt));
      camera.position.add(offset);
      orbit.target.add(offset);
    }
    remember();
  }

  function rememberRide() {
    if (!ride) return;
    angles.setFromVector3(offset.subVectors(camera.position, orbit.target));
    ride.yaw = angles.theta - ride.heading;
    ride.pitch = angles.phi;
    ride.distance = angles.radius;
    ride.angle = angles.theta;
  }
  function start() {
    dragging = true;
    if (chat) chat.manual = true;
    else preset = null;
  }
  function end() { dragging = false; rememberRide(); }
  orbit.addEventListener('start', start);
  orbit.addEventListener('end', end);

  function follow(position, heading, dt) {
    if (!ride || !orbit.enabled) return;
    ride.heading = heading;
    target.copy(surfCameraTarget(position, heading));
    if (ride.diving) target.y = position.y + 0.1;
    if (dt) target.y = MathUtils.lerp(orbit.target.y, target.y, 1 - Math.exp(-dt * 4));
    if (dragging) offset.subVectors(camera.position, orbit.target);
    else {
      ride.angle = smoothCameraAngle(ride.angle, heading + ride.yaw, dt);
      offset.setFromSpherical(angles.set(ride.distance, ride.pitch, ride.angle));
    }
    place(target, offset);
    if (ride.diving) {
      // Apply the shelf and waterline limits after orbiting, without changing
      // the user's chosen orbit when the camera clears the shallows.
      const p = camera.position;
      const a = Math.atan2(p.z, p.x);
      const radius = MathUtils.clamp(Math.hypot(p.x, p.z), coastRadius(a) * 1.15 + 1, OCEAN_RADIUS - 0.8);
      p.x = Math.cos(a) * radius;
      p.z = Math.sin(a) * radius;
      p.y = MathUtils.clamp(p.y, seabedHeight(p.x, p.z) + 0.25, SEA_LEVEL - 0.25);
      camera.lookAt(orbit.target);
    }
  }

  function setSurfFollow(enabled, position, heading = 0, diving = false) {
    if (!orbit.enabled) return;
    endChat();
    tracking = false;
    preset = null;
    ride = enabled ? {
      diving, heading, yaw: 0.55, angle: heading + 0.55, pitch: diving ? 1.53 : 1.12, distance: diving ? 7 : 12,
    } : null;
    limits();
    if (ride) follow(position, heading, 0);
    else frame('reset');
  }

  function command(action, tree, position, bird) {
    if (!orbit.enabled) return;
    if (position) player = position;
    if (action === 'parrot-chat-end') return endChat();
    if (chat) return;
    if (!ride && bird && (action === 'parrot-chat' || action === 'parrot')) {
      if (action === 'parrot-chat') {
        chat = { bird, position: camera.position.clone(), target: orbit.target.clone(), aspect: camera.aspect };
        limits();
        fitChat();
      } else {
        tracking = panned = false;
        preset = null;
      }
      return frameParrot(bird);
    }
    if (action === 'surf-front' && ride) {
      ride.yaw = 0.55;
      ride.pitch = ride.diving ? 1.53 : 1.12;
      return;
    }
    if (['in', 'out', 'left', 'right', 'top', 'angled', 'side'].includes(action)) {
      preset = null;
      angles.setFromVector3(offset.subVectors(camera.position, orbit.target));
      if (action === 'in') angles.radius *= 0.8;
      if (action === 'out') angles.radius *= 1.25;
      if (action === 'left') angles.theta -= Math.PI / 6;
      if (action === 'right') angles.theta += Math.PI / 6;
      if (action === 'top') angles.phi = 0.025;
      if (action === 'angled') angles.phi = 0.94;
      if (action === 'side') angles.phi = 1.54;
      place(orbit.target, offset.setFromSpherical(angles));
      rememberRide();
      return;
    }
    if (ride || (!tree && ['christmas', 'fir'].includes(action))) return;
    if (landmarks[action] || ['focus', 'player', 'overhead', 'reset', 'christmas', 'fir'].includes(action)) {
      frame(action, tree);
    }
  }

  return {
    setActive, update, command, setSurfFollow, follow,
    get trackingPlayer() { return tracking; },
    getView: () => ({ position: camera.position.clone(), target: orbit.target.clone(), tracking, panned }),
    resize() {
      limits();
      if (chat) {
        fitChat();
        frameParrot(chat.bird);
      }
      else if (orbit.enabled && preset) frame(preset, fixture);
    },
    setBuilding(enabled) {
      orbit.mouseButtons.LEFT = enabled ? null : MOUSE.ROTATE;
      orbit.mouseButtons.RIGHT = enabled ? MOUSE.ROTATE : MOUSE.PAN;
    },
    dispose() {
      orbit.removeEventListener('start', start);
      orbit.removeEventListener('end', end);
      orbit.dispose();
    },
  };
}
