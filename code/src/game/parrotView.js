import * as THREE from 'three';
import { createParrotModel } from './parrotModel.js';
import { callParrot, createParrotFlight, stepParrotFlight } from './parrotFlight.js';
import { PARROT_PERCH, terrainHeight } from './world.js';

export function createParrotView(scene, shoulderPerch) {
  const root=new THREE.Group();root.name='parrot-tree-perch';scene.add(root);
  const {x,z,height}=PARROT_PERCH,y=terrainHeight(x-.75,z)+height;
  const tree = new THREE.Vector3(x, y, z);
  const treeHeading = -2.1;
  // Keep the gripping section parallel to the macaw's local X axis. Both
  // sets of opposing toes curve around the same 38 mm branch at y = -30 mm.
  const grip = distance => new THREE.Vector3(
    x + Math.cos(treeHeading) * distance, y - 0.03, z - Math.sin(treeHeading) * distance,
  );
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(x - 0.75, y - 0.4, z),
    new THREE.Vector3(x - 0.4, y - 0.12, z + 0.14),
    grip(0.21), grip(0.12), grip(0), grip(-0.12), grip(-0.31),
  ]);
  const geometry = new THREE.TubeGeometry(curve, 40, 0.038, 10, false);
  const material = new THREE.MeshStandardMaterial({ color: '#8a694d', roughness: 1 });
  root.add(new THREE.Mesh(geometry, material));
  const bird = createParrotModel();
  // On the shoulder lean away from the explorer's ear, below the hat brim.
  const shoulderScale = 0.48;
  const shoulderLean = 0.24;
  bird.root.position.copy(tree);
  bird.root.rotation.y = treeHeading;
  root.add(bird.root);

  const flight = createParrotFlight();
  const from = new THREE.Vector3();
  const target = new THREE.Vector3();
  const approach = new THREE.Vector3();
  const departure = new THREE.Vector3();
  const heading = new THREE.Quaternion();
  const facing = new THREE.Vector3();
  const lastPosition = new THREE.Vector3();
  let activity = 'idle';
  let duration = 1, cruiseHeight = 0, startScale = 1, startHeading = 0, startLean = 0, airTime = 0;

  function readTarget() {
    if (flight.destination === 'tree') {
      target.copy(tree);
      approach.set(tree.x + 0.9, tree.y + 0.9, tree.z);
      return treeHeading;
    }
    shoulderPerch.getWorldPosition(target);
    shoulderPerch.getWorldQuaternion(heading);
    facing.set(0, 0, 1).applyQuaternion(heading);
    const yaw = Math.atan2(facing.x, facing.z);
    approach.set(-0.9, 0.9, 0).applyQuaternion(heading).add(target);
    return yaw;
  }

  function command(destination, canLand) {
    const leavingShoulder = flight.perch === 'shoulder';
    if (!callParrot(flight, destination, Boolean(shoulderPerch && canLand))) return;
    from.copy(bird.root.position);
    startScale = bird.root.scale.x;
    startHeading = bird.root.rotation.y;
    startLean = bird.root.rotation.z;
    // Leave sideways before climbing, so the crown clears the explorer's brim.
    departure.set(-Math.cos(startHeading), 0, Math.sin(startHeading)).multiplyScalar(leavingShoulder ? 0.68 : 0);
    readTarget();
    duration = THREE.MathUtils.clamp(from.distanceTo(target) / 7 + 0.8, 1.2, 5.5);
    cruiseHeight = Math.max(from.y, target.y) + 2;
    for (let i = 0; i <= 16; i++) {
      const px = THREE.MathUtils.lerp(from.x, target.x, i / 16);
      const pz = THREE.MathUtils.lerp(from.z, target.z, i / 16);
      cruiseHeight = Math.max(cruiseHeight, terrainHeight(px, pz) + 4);
    }
  }

  function update(time, daylight, reduceMotion, seconds = 0, canLand = true) {
    if (!canLand) command('tree', false);
    const yaw = readTarget();
    const t = stepParrotFlight(flight, seconds, duration);
    let spread = 0;
    const scale = flight.destination === 'shoulder' ? shoulderScale : 1;
    const lean = flight.destination === 'shoulder' ? shoulderLean : 0;
    if (flight.perch) {
      airTime = 0;
      bird.root.position.copy(target);
      bird.root.rotation.y = yaw;
      bird.root.rotation.z = lean;
      bird.root.scale.setScalar(scale);
    } else {
      airTime += seconds;
      lastPosition.copy(bird.root.position);
      const travel = THREE.MathUtils.smoothstep(t, 0.12, 0.78);
      const land = THREE.MathUtils.smoothstep(t, 0.78, 1);
      const delay = departure.lengthSq() ? 0.04 : 0;
      const climb = THREE.MathUtils.smoothstep(t, delay, 0.22);
      bird.root.position.lerpVectors(from, approach, travel)
        .addScaledVector(departure, THREE.MathUtils.smoothstep(t, 0, 0.08) * (1 - travel))
        .lerp(target, land);
      const descent = THREE.MathUtils.smoothstep(t, 0.55, 0.78);
      // Fold the wings and dip below the brim before gliding inward.
      const settle = flight.destination === 'shoulder' ? 1 - (1 - land) ** 3 : land;
      bird.root.position.y = THREE.MathUtils.lerp(
        THREE.MathUtils.lerp(from.y, Math.max(cruiseHeight, approach.y + 1), climb),
        THREE.MathUtils.lerp(approach.y, target.y, settle), descent,
      );
      const dx = bird.root.position.x - lastPosition.x, dz = bird.root.position.z - lastPosition.z;
      const turn = (a, b, amount) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * amount;
      const direction = Math.hypot(dx, dz) > 0.001 ? Math.atan2(-dx, -dz) : bird.root.rotation.y;
      bird.root.rotation.y = turn(turn(startHeading, direction, climb), yaw, THREE.MathUtils.smoothstep(t, 0.72, 0.98));
      bird.root.rotation.z = startLean * (1 - climb) + lean * land;
      bird.root.scale.setScalar(THREE.MathUtils.lerp(startScale, scale, THREE.MathUtils.smoothstep(t, 0.5, 1)));
      const fold = flight.destination === 'shoulder' ? 0.91 : 1;
      spread = THREE.MathUtils.smoothstep(t, delay, 0.12) * (1 - THREE.MathUtils.smoothstep(t, fold - 0.13, fold));
    }
    bird.update(time, { daylight, reduceMotion, chat: activity, flight: spread, flightTime: airTime });
  }

  return {
    root, bird: bird.root, command, update,
    status: () => flight.perch ?? (flight.destination === 'tree' ? 'toTree' : 'toShoulder'),
    hit(raycaster) {
      bird.root.updateWorldMatrix(true, true);
      return raycaster.intersectObject(bird.root, true).length > 0;
    },
    setActivity(value) {
      activity = ['idle', 'listening', 'thinking', 'speaking'].includes(value) ? value : 'idle';
    },
    dispose() {
      bird.dispose();
      root.removeFromParent();
      geometry.dispose();
      material.dispose();
    },
  };
}
