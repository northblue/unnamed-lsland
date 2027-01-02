import { coastRadius, terrainHeight } from './world.js';
import { bridgeEntrance, enterBridge, stationBridge, walkBridge } from './stationBridge.js';

// The atlas is a session-only model. Original sports coordinates stay in world.js.
export const TAU = 2 * Math.PI;
// Leave room for the original surf circuit and its wave crests inside the rail.
export const TRACK = 65;
export const SWIM_LIMIT = TRACK - 3;
export const STOP = 4;
export const LEG = 15;
export const SCALE = 0.70;
export const VEHICLES = ['train', 'boat', 'sub'];
export const BLOCKS = ['#ff6352', '#ffca38', '#398bea', '#33c18c'];
export const FISH = ['gold', 'blue', 'coral', 'silver'];
export const polar = (r, a) => ({ x: r * Math.sin(a), z: r * Math.cos(a) });

// Route order supplies the map, rides and train stops. Keep home first and
// its bridge facing the same beach when extending the circuit.
const route = [
  { key: 'home', rides: [] },
  { key: 'funfair', rides: ['wheel', 'carousel', 'bricks'] },
  { key: 'coral', rides: ['tank', 'villa'] },
];
const legAngle = TAU / route.length;
export const ISLES = route.map(({ key, rides }, id) => {
  const angle = -Math.PI / 3 - id * legAngle;
  const center = polar(31, angle);
  // Give the explorer a clear sight line between the fir and the basketball court.
  const landing = id === 0 ? { x: center.x + 7.7, z: center.z + 5.2 } : polar(21, angle);
  const station = polar(TRACK - 2, angle);
  return { id, key, rides, angle, ...center, landing, station, bridge: stationBridge(id, station, angle) };
});
export const RIDES = ISLES.map(island => island.rides);
export const PERIOD = ISLES.length * (LEG + STOP);
export const VILLA_ISLAND = ISLES.find(island => island.rides.includes('villa'));
export const VILLAS = [22, 25.5, 29, 32.5, 36].map((d, i) => ({ d, side: i % 2 === 0 ? 1 : -1 }));
// Local +Z runs along the pier, +X points towards the southeast.
export function jetty(x, z) {
  return { x: VILLA_ISLAND.x + (x - z) * Math.SQRT1_2, z: VILLA_ISLAND.z + (x + z) * Math.SQRT1_2 };
}
export function villaPoint(i, x = 0, z = 0) {
  const { d, side } = VILLAS[i];
  return { ...jetty(side * (5.18 + z), d - side * x), angle: (side * Math.PI) / 2 - Math.PI / 4 };
}
const ladders = VILLAS.map((_, i) => villaPoint(i, 1.37, 4));
export function nearbyDeck(s) {
  if (s.mode === 'villa') return s.villa;
  if (s.mode !== 'swim') return -1;
  let nearest = -1,
    reach = 5;
  ladders.forEach(({ x, z }, i) => {
    const distance = Math.hypot(x - s.x, z - s.z);
    if (distance < reach) {
      nearest = i;
      reach = distance;
    }
  });
  return nearest;
}

export function radius(id, a) {
  if (id === 0) return SCALE * coastRadius(a);
  return 15.8 + 1.3 * Math.sin(3 * a + id) + 0.85 * Math.cos(5 * a - id) + 0.48 * Math.sin(8 * a);
}
export function groundAt(x, z) {
  for (const island of ISLES) {
    const dx = x - island.x,
      dz = z - island.z;
    const edge = radius(island.id, Math.atan2(dz, dx)) - Math.hypot(dx, dz);
    if (edge >= 0)
      return {
        island: island.id,
        y: island.id === 0 ? SCALE * terrainHeight(dx / SCALE, dz / SCALE) : Math.min(0.85, 0.12 + edge * 0.29),
      };
  }
  return { island: -1, y: 0 };
}

// Sinusoidal acceleration for the first and last second, constant speed between.
export function trainAt(time, offset = 0) {
  const phase = ((time % PERIOD) + PERIOD) % PERIOD;
  const leg = Math.floor(phase / (STOP + LEG));
  const t = phase - leg * (STOP + LEG) - STOP;
  const ramp = (s) => 0.5 * (s - Math.sin(Math.PI * s) / Math.PI);
  const distance = t <= 0 ? 0 : t < 1 ? ramp(t) : t > LEG - 1 ? LEG - 1 - ramp(LEG - t) : t - 0.5;
  const angle = ISLES[leg].angle - (legAngle * distance) / (LEG - 1) + offset / TRACK;
  return {
    ...polar(TRACK, angle),
    angle,
    station: t <= 0 ? leg : -1,
    next: (leg + 1) % ISLES.length,
    seconds: Math.ceil(t <= 0 ? -t : LEG - t),
  };
}
export function arrival(time, id) {
  return trainAt(time).station === id ? 0 : Math.ceil((((id * (STOP + LEG) - time) % PERIOD) + PERIOD) % PERIOD);
}
function port(s) {
  return ISLES.find((isle) => Math.cos(s.cruise - isle.angle) > Math.cos(0.34))?.id;
}

export function newTrip() {
  return {
    mode: 'map',
    home: 0,
    ...ISLES[0].landing,
    time: 0,
    heading: 0,
    target: null,
    cabin: false,
    depth: 0,
    cruise: 0,
    moving: false,
    waiting: false,
    destination: null,
    selected: 0,
    clearWater: true,
    blocks: [],
    fish: [0, 1, 2, 3],
    fedAt: -10,
  };
}

function land(s, id) {
  Object.assign(s, {
    mode: 'walk',
    home: id,
    ...ISLES[id].landing,
    heading: 0,
    moving: false,
    target: null,
    cabin: false,
    waiting: false,
    destination: null,
    depth: 0,
  });
}

function isIsland(id) {
  return Number.isInteger(id) && id >= 0 && id < ISLES.length;
}

export function command(s, action, n) {
  // The show temporarily borrows the camera, never a landing point or a ride.
  if (s.mode === 'fireworks') {
    if (action === 'exit') {
      s.mode = s.beforeShow;
      delete s.beforeShow;
    }
    return;
  }
  if (action === 'fireworks' && (s.mode === 'map' || s.mode === 'walk')) {
    s.beforeShow = s.mode;
    s.mode = 'fireworks';
    return;
  }
  if (action === 'map') {
    land(s, s.home);
    s.mode = 'map';
  } else if (action === 'exit') land(s, s.home);
  else if (action === 'land' && isIsland(n) && s.mode === 'map') land(s, n);
  else if (action === 'swim' && ['walk', 'map', 'swim'].includes(s.mode)) {
    if (n != null && !isIsland(n)) return;
    if (s.mode !== 'swim') Object.assign(s, ISLES[s.home].landing);
    Object.assign(s, { mode: 'swim', target: n ?? null });
  } else if (action === 'train' && ['map', 'walk', 'bridge'].includes(s.mode)) {
    Object.assign(s, { mode: 'train', destination: null, waiting: trainAt(s.time).station !== s.home, ...ISLES[s.home].station });
  } else if (action === 'destination' && s.mode === 'train' && isIsland(n) && n !== s.home) {
    s.destination = s.destination === n ? null : n;
  } else if (action === 'skip' && s.mode === 'train' && s.waiting) {
    s.time =
      Math.floor(s.time / PERIOD) * PERIOD +
      s.home * (LEG + STOP) +
      (s.time % PERIOD > s.home * (LEG + STOP) ? PERIOD : 0);
    advance(s, 0);
  } else if (action === 'alight' && s.mode === 'train' && !s.waiting) {
    const id = trainAt(s.time).station;
    if (id >= 0) land(s, id);
  } else if (['boat', 'sub'].includes(action) && ['map', 'walk'].includes(s.mode)) {
    Object.assign(s, { mode: action, cruise: ISLES[s.home].angle, cabin: false, depth: 0 });
  } else if (action === 'dock' && s.mode === 'boat' && port(s) != null) land(s, port(s));
  else if (action === 'cabin' && VEHICLES.includes(s.mode) && !s.waiting) s.cabin = !s.cabin;
  else if (action === 'dive' && s.mode === 'sub') s.deep = !s.deep;
  else if (s.mode === 'walk' && ISLES[s.home].rides.includes(action)) {
    s.mode = action;
    s.villa = 0;
  } else if (s.mode === 'villa' && action === 'splash') {
    const { x, z, angle } = ladders[s.villa];
    Object.assign(s, { mode: 'swim', x, z, heading: angle + Math.PI, target: null });
  } else if (s.mode === 'swim' && action === 'climb') {
    const i = nearbyDeck(s);
    if (i !== -1) {
      land(s, VILLA_ISLAND.id);
      s.villa = i;
      s.mode = 'villa';
    }
  } else if (s.mode === 'villa' && action === 'next') s.villa = (s.villa + 1) % VILLAS.length;
  else if (s.mode === 'villa' && action === 'water') s.clearWater = !s.clearWater;
  else if (s.mode === 'bricks') {
    if (action === 'color' && BLOCKS[n]) s.selected = n;
    if (action === 'undo') s.blocks.pop();
    if (action === 'block' && Number.isInteger(n) && n >= 0 && n < 36) {
      const level = s.blocks.filter((b) => b.cell === n).length;
      if (level < 6) s.blocks.push({ cell: n, level, color: s.selected });
    }
  } else if (s.mode === 'tank') {
    if (action === 'feed') s.fedAt = s.time;
    if (action === 'add' && FISH[n] && s.fish.length < 12) s.fish.push(n);
    if (action === 'remove' && s.fish.length) s.fish.pop();
  }
  if (s.mode !== 'sub') s.deep = false;
}

export function advance(s, dt, dx = 0, dz = 0) {
  s.time += dt;
  s.moving = false;
  if (s.mode === 'bridge') return walkBridge(s, ISLES[s.home].bridge, dt, dx, dz);
  if (s.mode === 'train') {
    const train = trainAt(s.time);
    if (train.station === s.home) s.waiting = false;
    if (!s.waiting) {
      s.x = train.x;
      s.z = train.z;
      if (train.station !== -1) s.home = train.station;
      if (train.station === s.destination) land(s, train.station);
    }
    return;
  }
  if (s.mode === 'boat' || s.mode === 'sub') {
    const boat = s.mode === 'boat';
    s.cruise -= dt * (boat ? 0.15 : 0.24);
    s.depth += Math.sign((s.deep ? 6 : 0) - s.depth) * Math.min(dt * 2, Math.abs((s.deep ? 6 : 0) - s.depth));
    Object.assign(s, polar(boat ? TRACK + 11 : 10, s.cruise));
  }
  if (!['swim', 'walk'].includes(s.mode)) return;
  if (dx || dz) s.target = null;
  let distance = Infinity;
  if (s.target !== null) {
    const goal = ISLES[s.target].landing;
    dx = goal.x - s.x;
    dz = goal.z - s.z;
    distance = Math.hypot(dx, dz);
    if (distance < 0.12) {
      land(s, s.target);
      return;
    }
  }
  const length = Math.hypot(dx, dz);
  if (length < 0.01) return;
  const step = Math.min(distance, dt * (groundAt(s.x, s.z).island < 0 ? 1.92 : 4.9));
  const x = s.x + (dx / length) * step,
    z = s.z + (dz / length) * step;
  const bridge = ISLES[s.home].bridge;
  if (s.mode === 'walk' && dx * bridge.dx + dz * bridge.dz > 0 && bridgeEntrance(bridge, {x, z})) {
    enterBridge(s, bridge);
    return;
  }
  if (Math.hypot(x, z) > SWIM_LIMIT) return;
  const { island } = groundAt(x, z);
  if (island >= 0) s.home = island;
  // At the first strip of sand the home game's collision system takes over.
  // Steering to a point inland would swim through huts and trees.
  if (island === 0 && s.target === 0) s.target = null;
  Object.assign(s, {
    x,
    z,
    mode: island < 0 || s.target !== null ? 'swim' : 'walk',
    moving: true,
    heading: Math.atan2(-dx, -dz),
  });
}

export function tripHud(s) {
  const hud = { mode: s.mode, home: s.home, cabin: s.cabin, target: s.target };
  if (s.mode === 'bridge') return { ...hud, platform: s.distance >= ISLES[s.home].bridge.length };
  if (s.mode === 'train') {
    const { station, next, seconds } = trainAt(s.time);
    return { ...hud, destination: s.destination, waiting: s.waiting, station, next, seconds: s.waiting ? arrival(s.time, s.home) : seconds };
  }
  if (s.mode === 'bricks') return { ...hud, selected: s.selected, count: s.blocks.length };
  if (s.mode === 'boat') return { ...hud, port: port(s) };
  if (s.mode === 'swim') return { ...hud, deck: nearbyDeck(s) };
  if (s.mode === 'villa') return { ...hud, villa: s.villa, clearWater: s.clearWater };
  if (s.mode === 'tank') return { ...hud, count: s.fish.length, fed: s.time - s.fedAt < 4 };
  if (s.mode === 'sub') return { ...hud, deep: s.deep, depth: Math.round(s.depth) };
  return hud;
}
