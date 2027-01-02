import * as T from 'three';
import { TAU } from './lagoon.js';

const cream = '#fff1cd', brass = '#ffbf54', teal = '#137e80', navy = '#174659';
const bulb = '!#ffecac', pearl = '!#fff9e3';
const radius = 7.1, floor = -1.09, cars = 12;
const panels = 12, arc = TAU / panels;

// A sector of the basket or canopy. Adjacent pieces meet at the same
// meridian, so the coloured fabric and raised bands follow the same curve.
export function wheelShapes() {
  const panel = (profile) => new T.LatheGeometry(
    profile.map(([r, y]) => new T.Vector2(r, y)), 4, -arc / 2, arc
  );
  const star = new T.Shape();
  for (let i = 0; i < 10; i++) {
    const a = i * TAU / 10, r = i % 2 ? 0.49 : 1;
    const x = -r * Math.sin(a), y = r * Math.cos(a);
    if (!i) star.moveTo(x, y);
    else star.lineTo(x, y);
  }
  star.closePath();
  return {
    basket: panel([[0.76,-0.19],[0.9,-0.12],[0.99,0.01],[1,0.38],[0.98,0.56],
      [0.9,0.56],[0.91,0.38],[0.9,0.02],[0.82,-0.1]]),
    piping: panel([[0.89,-0.5],[0.97,-0.5],[1,-0.24],[1,0.24],[0.97,0.5],[0.89,0.5],[0.89,-0.5]]),
    awning: panel([[0,0.82],[1.12,0.82],[1.12,0.87],[1.05,0.94],[0.83,1.045],
      [0.52,1.14],[0.19,1.19],[0,1.19]]),
    star: new T.ExtrudeGeometry(star, { depth: 1, bevelEnabled: false }),
  };
}

function crest(model, y, z, r) {
  const disc = (color, size, forward, width) =>
    model.piece('rod', color, 0, y, z + r * forward, r * size, r * width, r * size, Math.PI / 2);
  disc(brass, 1, 0, 0.22);
  disc(navy, 0.84, 0.12, 0.08);
  model.piece('star', bulb, 0, y, z + r * 0.17, r * 0.72, r * 0.72, r * 0.12);
}

function decorateCabin(cabin, color) {
  cabin.piece('rod', navy, 0, floor - 0.12, 0, 0.79, 0.2, 0.79);
  cabin.piece('rod', '#d18a51', 0, floor - 0.03, 0, 0.93, 0.06, 0.93);
  for (let i = 0; i < panels; i++) {
    const a = arc * i, sin = Math.sin(a), cos = Math.cos(a);
    const fabric = i % 2 ? cream : color;
    cabin.piece('basket', color, 0, floor, 0, 1, 1, 1, 0, a);
    cabin.piece('piping', brass, 0, floor + 0.56, 0, 1.025, 0.09, 1.025, 0, a);
    cabin.piece('piping', cream, 0, floor + 0.07, 0, 1.006, 0.058, 1.006, 0, a);
    cabin.piece('awning', fabric, 0, 0, 0, 1, 1, 1, 0, a);
    // A scalloped valance with a small globe at each seam.
    cabin.piece('ball', fabric, 1.064 * sin, 0.836, 1.064 * cos, 0.29, 0.122, 0.072, 0, a);
    const x = Math.sin(a + arc / 2), z = Math.cos(a + arc / 2);
    cabin.piece('ball', pearl, x * 1.105, 0.811, z * 1.105, 0.046, 0.046, 0.046);
    if (i) cabin.piece('ball', bulb, sin, floor + 0.3, cos, 0.05, 0.05, 0.05);
    if (i % 3 !== 1) continue;
    cabin.piece('rod', brass, x * 0.95, 0.15, z * 0.95, 0.037, 1.4, 0.037);
    for (const y of [-0.454, 0.746]) {
      cabin.piece('rod', cream, x * 0.95, y, z * 0.95, 0.058, 0.14, 0.058);
      cabin.piece('ball', brass, x * 0.95, y, z * 0.95, 0.077, 0.077, 0.077);
    }
  }
  crest(cabin, floor + 0.307, 1.01, 0.224);
  cabin.piece('rod', brass, 0, 1.18, 0, 0.22, 0.1, 0.22);
  cabin.piece('rod', navy, 0, 1.22, 0, 0.118, 0.34, 0.118, Math.PI / 2);
  cabin.piece('ball', bulb, 0, 1.22, 0.17, 0.073, 0.073, 0.043);
  cabin.finish();
}

function frame(kit, axle) {
  // The legs and their braces stay behind the rotor's swept volume.
  const b = kit.assembly(axle);
  for (const side of [-1, 1]) {
    for (const z of [-1.48, -2.76]) b.beam(cream, 0.28, [0, 0, -1.62], [side * 3.45, -10.3, z]);
    b.box(teal, side * 3.45, -10.23, -2.12, 1.2, 0.52, 2.25);
    b.box(brass, side * 3.45, -9.92, -2.12, 1, 0.16, 2.05);
    b.beam(teal, 0.12, [side * 3.28, -9.76, -1.5], [0, -6.1, -1.54]);
  }
  b.beam(teal, 0.14, [-2.05, -6.1, -1.54], [2.05, -6.1, -1.54]);
  b.piece('rod', teal, 0, 0, -0.28, 1, 3.8, 1, Math.PI / 2);
  b.finish();
}

export function createWheel(root, kit, palette) {
  const axle = new T.Group();
  axle.position.set(-7.65, 11.1, -2.68);
  root.add(axle);
  frame(kit, axle);
  const w = kit.assembly(axle);
  w.root.name = 'ferris-rotor';
  const point = (a, r, z) => [r * Math.cos(a), r * Math.sin(a), z];
  for (const z of [-0.8, 0.8]) {
    w.piece('rim', teal, 0, 0, z, radius, radius, 5.6);
    w.piece('rim', cream, 0, 0, z, radius - 0.77, radius - 0.77, 4.2);
    w.piece('rim', bulb, 0, 0, z + 0.077, radius - 0.77, radius - 0.77, 1.2);
  }
  crest(w, 0, 1.55, 1.12);
  const hangers = [];
  let car;
  for (let i = 0; i < cars; i++) {
    const a = TAU * i / cars;
    const [x, y] = point(a, radius, 0);
    for (const side of [-1, 1]) {
      w.beam(cream, 0.076, point(a, 0.84, side * 0.65), [x, y, side * 0.8]);
      w.beam(brass, 0.035, point(a, 1, 0), point(a + side * Math.PI / cars, radius - 0.77, 0));
    }
    w.piece('gem', brass, ...point(a, 1.39, 1.23), 0.17, 0.49, 0.1, 0, 0, a - Math.PI / 2);
    w.piece('ball', pearl, ...point(a, 1.015, 1.685), 0.062, 0.062, 0.062);
    const step = TAU / (cars * 6);
    for (let j = 0; j < 6; j++) {
      const angle = a + j * step;
      const start = point(angle, j % 2 ? radius : radius - 0.77, 0.8);
      const end = point(angle + step, j % 2 ? radius - 0.77 : radius, 0.8);
      w.beam(brass, 0.037, start, end);
      w.piece('ball', j % 2 ? pearl : bulb, ...point(angle, radius, 0.93), 0.11, 0.11, 0.11);
    }
    w.beam(navy, 0.095, [x, y, -0.94], [x, y, 2.55]);
    w.piece('rod', brass, x, y, 1, 0.23, 0.25, 0.23, Math.PI / 2);
    const hanger = new T.Group();
    hanger.position.set(x, y, 2.55);
    w.root.add(hanger);
    hangers.push(hanger);
    const cabin = kit.assembly(hanger, 0, -1.22, 0);
    cabin.root.name = 'ferris-cabin';
    decorateCabin(cabin, palette[i % palette.length]);
    if (!i) car = cabin.root;
  }
  w.finish();
  const passenger = new T.Group();
  passenger.position.set(0, floor, 0.12);
  car.add(passenger);
  return {
    car, passenger,
    update(t) {
      w.root.rotation.z = t * 0.235;
      for (const hanger of hangers) hanger.rotation.z = -w.root.rotation.z;
    },
  };
}
