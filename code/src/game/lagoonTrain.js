import * as T from 'three';
import { PERIOD, TAU, TRACK, trainAt } from './lagoon.js';

const cream = '#fff1c9', brass = '#ffc052', iron = '#1b3241', teal = '#16605c';
const scarlet = '#dd372d', burgundy = '#951f29', wood = '#92422b', lamp = '!#fff1b1';
const sides = [-1, 1], halfPi = Math.PI / 2;
const spacing = 5, wheelRadius = 0.44, railTop = 1.64 + TRACK * 0.0027;
const stackX = -1.59;

// The cross-section runs across the coach. Extruding along X leaves a real
// underside for the roof seen from the driver's seat.
export function trainShapes() {
  const arch = new T.Shape();
  arch.moveTo(-1, 0);
  arch.quadraticCurveTo(0, 1.55, 1, 0);
  arch.lineTo(1, 0.23);
  arch.quadraticCurveTo(0, 1.77, -1, 0.23);
  arch.closePath();
  const canopy = new T.ExtrudeGeometry(arch, { depth: 1, curveSegments: 14, bevelEnabled: false });
  canopy.translate(0, 0, -0.5).rotateY(halfPi);
  const stack = new T.LatheGeometry([[0.14, 0], [0.16, 0.3], [0.32, 0.63], [0.34, 0.77],
    [0.26, 0.77], [0.24, 0.65], [0.09, 0.3]].map(p => new T.Vector2(...p)), 20);
  return { canopy, stack, barrel: new T.CylinderGeometry(1, 1, 1, 28) };
}

function roof(p, x, length, color) {
  const panel = (c, dx, y, w, h, d) => p.piece('canopy', c, x + dx, y, 0, w, h, d);
  panel(color, 0, 2.77, length, 0.4, 1.08);
  for (const side of sides) {
    panel(brass, side * (length / 2 - 0.02), 2.76, 0.066, 0.44, 1.09);
    p.box(brass, x, 2.81, side * 1.076, length, 0.065, 0.044);
  }
  // A raised lantern roof with louvres and a rolled metal cap.
  if (length < 3) return;
  p.box(iron, x, 3.14, 0, 3.28, 0.2, 0.85);
  for (const side of sides) {
    for (let i = -4; i <= 4; i++) p.box(cream, i * 0.35, 3.154, side * 0.43, 0.25, 0.09, 0.024);
  }
  panel(color, 0, 3.23, 3.5, 0.16, 0.56);
  for (const dx of [-1.64, 0, 1.64]) panel(brass, dx, 3.235, 0.048, 0.18, 0.57);
}

function chassis(p, engine, tail) {
  p.box(iron, 0, 0.69, 0, 4.48, 0.28, 1.16);
  p.box(wood, 0, 0.94, 0, 4.51, 0.14, 1.96);
  for (const side of sides) {
    p.box(brass, 0, 0.98, side * 0.98, 4.54, 0.063, 0.05);
    p.box(engine ? scarlet : iron, side * 2.22, 0.78, 0, 0.18, 0.28, 1.85);
    for (const z of sides) p.piece('rod', iron, side * 2.34, 0.78, z * 0.64, 0.118, 0.16, 0.118, 0, 0, halfPi);
    if (!(engine && side < 0 || tail && side > 0)) {
      p.box(iron, side * 2.39, 0.74, 0, 0.31, 0.14, 0.19);
      p.piece('rod', brass, side * 2.5, 0.74, 0, 0.118, 0.19, 0.118);
    }
  }
}

function locomotive(p) {
  // The train travels toward local -X.
  const barrel = (c, x, y, r, length) => p.piece('barrel', c, x, y, 0, r, length, r, 0, 0, halfPi);
  barrel(scarlet, -0.6, 1.63, 0.64, 2.4);
  barrel(iron, -1.93, 1.63, 0.645, 0.62);
  for (const x of [-2.23, -1.62, -0.84, -0.08, 0.48]) barrel(brass, x, 1.63, 0.667, 0.065);
  barrel(teal, -2.27, 1.63, 0.545, 0.072);
  barrel(brass, -2.33, 1.63, 0.335, 0.1);
  barrel(iron, -2.39, 1.63, 0.275, 0.05);
  barrel(lamp, -2.43, 1.63, 0.214, 0.062);
  for (let i = 0; i < 12; i++) {
    const a = TAU * i / 12;
    p.piece('ball', brass, -2.314, 1.63 + 0.46 * Math.cos(a), 0.46 * Math.sin(a), 0.035, 0.04, 0.04);
  }
  p.piece('stack', iron, stackX, 2.2, 0, 1, 1, 1);
  p.piece('barrel', brass, stackX, 2.935, 0, 0.35, 0.06, 0.35);
  p.piece('barrel', iron, stackX, 2.765, 0, 0.23, 0.07, 0.23);
  p.piece('barrel', brass, stackX, 2.31, 0, 0.215, 0.13, 0.215);
  p.piece('barrel', burgundy, -0.49, 2.29, 0, 0.255, 0.27, 0.255);
  p.piece('ball', brass, -0.49, 2.42, 0, 0.26, 0.17, 0.26);
  p.piece('barrel', brass, -0.49, 2.42, 0, 0.265, 0.046, 0.265);
  for (let i = -4; i <= 4; i++)
    p.beam(scarlet, 0.045, [-2.28, 0.71, i * 0.204], [-2.85 + Math.abs(i) * 0.066, 0.21, i * 0.224]);
  for (const s of sides) {
    p.beam(iron, 0.067, [-2.85, 0.21, 0], [-2.58, 0.21, s * 0.92]);
    p.beam(brass, 0.04, [-2.12, 1.7, s * 0.725], [0.62, 1.7, s * 0.725]);
    for (const x of [-2.1, -0.84, 0.46]) p.beam(brass, 0.032, [x, 1.68, s * 0.62], [x, 1.7, s * 0.73]);
    p.piece('rod', iron, -1.93, 0.64, s * 0.82, 0.195, 0.6, 0.195, 0, 0, halfPi);
    p.piece('rod', brass, -2.18, 0.64, s * 0.82, 0.21, 0.07, 0.21, 0, 0, halfPi);
    for (const x of [0.61, 2.08]) p.box(scarlet, x, 2.2, s * 0.86, 0.128, 1.42, 0.128);
    p.box(cream, 1.35, 2.7, s * 0.87, 1.52, 0.16, 0.116);
    p.box(brass, 1.35, 1.81, s * 0.91, 1.59, 0.07, 0.12);
    p.box(burgundy, 1.35, 1.38, s * 0.913, 1.28, 0.5, 0.04);
    p.piece('rod', brass, 1.35, 1.38, s * 0.95, 0.22, 0.06, 0.22, halfPi);
    p.piece('star', cream, 1.35, 1.38, s * 0.981, 0.16, 0.16, 0.03, 0, s < 0 ? Math.PI : 0);
  }
  p.box(scarlet, 1.35, 1.39, 0, 1.62, 0.79, 1.81);
  p.box(brass, 1.35, 1.79, 0, 1.62, 0.07, 1.84);
  p.box(wood, 0.64, 1.95, 0, 0.21, 0.26, 1.6);
  for (const [z, tilt] of [[0.08, -0.55], [0.36, 0.73]]) {
    p.piece('barrel', brass, 0.7, 2.09, z, 0.122, 0.13, 0.122, 0, 0, halfPi);
    p.piece('barrel', cream, 0.77, 2.09, z, 0.102, 0.02, 0.102, 0, 0, halfPi);
    p.beam(iron, 0.008, [0.782, 2.09, z], [0.782, 2.09 + 0.082*Math.cos(tilt), z + 0.082*Math.sin(tilt)]);
  }
  p.box(scarlet, 0.61, 2.76, 0, 0.14, 0.14, 1.87);
  roof(p, 1.35, 1.96, iron);
}

function coach(p, color, tail) {
  const trim = tail ? teal : burgundy;
  p.box(color, 0, 1.29, 0, 4.26, 0.57, 1.86);
  for (const side of sides) {
    const z = side * 0.93;
    p.box(cream, 0, 1.61, z, 4.34, 0.1, 0.14);
    p.box(cream, 0, 2.68, z, 4.34, 0.22, 0.13);
    p.box(trim, 0, 2.73, z * 1.075, 4.35, 0.065, 0.04);
    for (const x of [-2.08, -0.73, 0.73, 2.08]) {
      p.box(cream, x, 2.1, z, 0.128, 1.05, 0.118);
      p.box(brass, x, 1.71, z, 0.158, 0.1, 0.145);
      for (const d of sides) if (Math.abs(x + d * 0.13) < 2.12)
        p.box(cream, x + d * 0.115, 2.53, z, 0.29, 0.11, 0.105, 0, 0, d * Math.PI / 4);
    }
    for (const x of [-1.39, 0, 1.39]) {
      p.box(trim, x, 1.29, z, 1.25, 0.39, 0.04);
      p.box(color, x, 1.29, side * 0.96, 1.16, 0.3, 0.036);
      p.piece('ball', lamp, x, 2.535, z, 0.092, 0.101, 0.088);
    }
    p.box(wood, side * 2.06, 2.15, 0, 0.09, 1.16, 1.78);
    p.box(cream, side * 2.12, 2.13, 0, 0.05, 0.94, 1.48);
    p.box(iron, side * 2.15, 2.13, 0, 0.04, 0.8, 1.33);
    p.box(brass, side * 2.18, 2.13, 0, 0.042, 0.82, 0.065);
    if (tail) p.piece('rod', '!#ff4c2e', 2.16, 1.3, side * 0.69, 0.103, 0.12, 0.103, 0, 0, halfPi);
  }
  p.box(wood, 0, 1.58, 0, 4.1, 0.058, 1.79);
  for (const x of [-0.86, 0.57, 1.91]) {
    p.box(trim, x - 0.21, 1.7, 0, 0.47, 0.18, 1.46);
    p.box(trim, x, 1.87, 0, 0.095, 0.49, 1.46, 0, 0, -0.1);
    p.box(brass, x, 2.1, 0, 0.12, 0.057, 1.49);
  }
  roof(p, 0, 4.56, trim);
}

// The round tyres and hubs are static within each car. Only one instanced
// group of spokes per axle and one pair of connecting rods need to move.
function runningGear(p, kit, engine) {
  const axles = engine ? [-1.15, 0.08, 1.31] : [-1.39, 1.39];
  const spokes = axles.map(x => {
    const axle = kit.assembly(p.root, x, wheelRadius, 0);
    const disk = (c, z, r, w) => p.piece('barrel', c, x, wheelRadius, z, r, w, r, halfPi);
    for (const s of sides) {
      disk(iron, s * 0.66, wheelRadius, 0.235);
      disk(brass, s * 0.786, 0.377, 0.036);
      disk(iron, s * 0.81, 0.318, 0.026);
      disk(brass, s * 0.85, 0.115, 0.085);
      for (let j = 0; j < 5; j++)
        axle.box(engine ? scarlet : cream, 0, 0, s * 0.841, 0.66, 0.052, 0.032, 0, 0, j * Math.PI / 5);
    }
    return axle.finish();
  });
  const rods = kit.assembly(p.root);
  if (engine) for (const s of sides) {
    rods.box('#cedae2', 0.08, 0, s * 0.91, 2.46, 0.09, 0.072);
    for (const x of axles) rods.piece('rod', brass, x, 0, s * 0.94, 0.093, 0.106, 0.093, halfPi);
  }
  const linkage = rods.finish();
  return angle => {
    for (const axle of spokes) axle.rotation.z = angle;
    if (engine) linkage.position.set(0.225 * Math.cos(angle), wheelRadius + 0.225 * Math.sin(angle), 0);
  };
}

function steamTrail(scene) {
  const clouds = new T.InstancedMesh(new T.SphereGeometry(1, 10, 7),
    new T.MeshBasicMaterial({ color: '#f6fbff', transparent: true, opacity: 0.39, depthWrite: false }), 12);
  clouds.name = 'locomotive-steam';
  clouds.frustumCulled = false;
  scene.add(clouds);
  const puff = new T.Object3D();
  return (time, reduced) => {
    let count = 0;
    if (!reduced) for (let i = 0; i < 12; i++) {
      const age = (i + (time * 12) % 1) / 12;
      // Keep each exhaust puff over the place where it left the chimney.
      const source = trainAt(time - age, -spacing);
      if (source.station !== -1) continue;
      const phase = age * Math.PI;
      puff.position.set(source.x + stackX * Math.cos(source.angle) + age * 0.33,
        railTop + 3 + age * 1.86, source.z - stackX * Math.sin(source.angle) + age * 0.15);
      puff.scale.setScalar((0.12 + 0.37 * Math.sin(phase)) * (1 - age ** 4));
      puff.updateMatrix();
      clouds.setMatrixAt(count++, puff.matrix);
    }
    clouds.count = count;
    clouds.visible = count > 0;
    if (count) clouds.instanceMatrix.needsUpdate = true;
  };
}

export function createIslandTrain(scene, kit) {
  const cars = [scarlet, '#ffb631', '#19b8a4'].map((color, i) => {
    const p = kit.assembly(scene);
    const engine = i === 0;
    p.root.name = engine ? 'island-locomotive' : 'island-coach-' + i;
    chassis(p, engine, i === 2);
    if (engine) locomotive(p);
    else coach(p, color, i === 2);
    const roll = runningGear(p, kit, engine);
    return { root: p.finish(), roll };
  });
  const steam = steamTrail(scene);
  return (time, reduced = false) => {
    // Count complete revolutions as well, so the crank cannot jump at stop 01.
    const distance = (Math.floor(time / PERIOD) * TAU + trainAt(0).angle - trainAt(time).angle) * TRACK;
    cars.forEach(({root, roll}, i) => {
      const { x, z, angle } = trainAt(time, (i - 1) * spacing);
      root.position.set(x, railTop, z);
      root.rotation.y = angle;
      roll(reduced ? 0 : distance / wheelRadius);
    });
    steam(time, reduced);
  };
}

export function trainCabView(camera, time) {
  const { x, z, angle } = trainAt(time, -spacing);
  const cos = Math.cos(angle), sin = Math.sin(angle);
  const local = (dx, y, dz) => new T.Vector3(x + dx * cos + dz * sin, y + railTop, z - dx * sin + dz * cos);
  camera.position.copy(local(1.46, 2.48, -0.31));
  camera.lookAt(local(-11, 1.24, -3.65));
}
