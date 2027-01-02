// Atlas units. Both the wooden steps and the walker's feet sample this profile.
export const PLANK_SPACING = 0.6;
export const PLATFORM_EDGE = 3.4;
export const HALF_WIDTH = 1.3;
export const PLATFORM_HEIGHT = 1.725;

export function stationBridge(id, station, angle) {
  const steps = id === 0 ? 30 : 25;
  const span = steps * PLANK_SPACING;
  const length = span + PLATFORM_EDGE;
  const dx = Math.sin(angle), dz = Math.cos(angle);
  return { id, station, steps, span, length, dx, dz };
}

// Distance along the bridge starts at the beach and increases toward the train.
export function deckHeight(bridge, distance) {
  const t = Math.max(0, Math.min(1, 1 - distance / bridge.span));
  const arch = bridge.id === 0 ? 3.55 * Math.sin(Math.PI * Math.pow(t, 0.72)) : 0;
  return t === 0 ? PLATFORM_HEIGHT : 1.57 - 0.85 * t + arch;
}

export function bridgePoint(bridge, distance, side = 0) {
  const offset = distance - bridge.length;
  return {
    x: bridge.station.x + bridge.dx * offset + bridge.dz * side,
    z: bridge.station.z + bridge.dz * offset - bridge.dx * side,
  };
}

// The diving equipment is just outside the south railing. Only walkers
// approaching the actual ramp can enter, so swimmers can pass underneath.
export function bridgeEntrance(bridge, point, approach = false) {
  const x = point.x - bridge.station.x, z = point.z - bridge.station.z;
  const along = x * bridge.dx + z * bridge.dz + bridge.length;
  const side = x * bridge.dz - z * bridge.dx;
  return along >= (approach ? -1.35 : -0.3) && along <= 3.4 && Math.abs(side) <= HALF_WIDTH;
}

export function enterBridge(s, bridge) {
  Object.assign(s, bridgePoint(bridge, 0), {
    mode: 'bridge', distance: 0, direction: 1, moving: true,
    heading: Math.atan2(-bridge.dx, -bridge.dz),
  });
}

// Guide the explorer between the rails, including when the touch joystick
// changes hands at the boundary between the home island and the atlas.
export function walkBridge(s, bridge, dt, dx, dz) {
  const along = dx * bridge.dx + dz * bridge.dz;
  if (Math.abs(along) > 0.22) s.direction = Math.sign(along);
  s.distance = Math.min(bridge.length, s.distance + s.direction * dt * 4.2);
  if (s.distance < 0) {
    s.mode = 'walk';
    s.distance = -0.45;
  }
  Object.assign(s, bridgePoint(bridge, s.distance));
  s.heading = Math.atan2(-bridge.dx * s.direction, -bridge.dz * s.direction);
  s.moving = s.distance < bridge.length;
}
