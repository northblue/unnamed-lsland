import { ISLES, SCALE, SWIM_LIMIT, groundAt } from './lagoon.js';
import { coastRadius, isLand } from './world.js';
import { isPlayerTrapped } from './playerRecovery.js';

// The playable island is the world origin. The railway and its map keep their
// own coordinates. Never put a train, boat or swimmer position into a save.
const center = ISLES[0];
export const onMainIsland = s => s.mode === 'walk' && s.home === 0;
export function toMain({ x, z }) {
  return { x: (x - center.x) / SCALE, z: (z - center.z) / SCALE };
}
export function toLagoon({ x, z }) {
  return { x: center.x + x * SCALE, z: center.z + z * SCALE };
}

// Leave from the nearest beach for a shore walk, or face the pool from inland.
export function swimStart(player) {
  const atBeach = !isLand(player.x, player.z, 2);
  const a = atBeach ? Math.atan2(player.z, player.x) : Math.atan2(-center.z, -center.x);
  // The railway is close to the lighthouse. Find water on its inner side.
  for (let i = 0; i <= 24; i++) {
    const angle = a + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.06;
    const r = coastRadius(angle) + 2.6;
    const p = toLagoon({ x: r * Math.cos(angle), z: r * Math.sin(angle) });
    if (Math.hypot(p.x, p.z) < SWIM_LIMIT - 0.25 && groundAt(p.x, p.z).island < 0) return p;
  }
  return {x:0, z:0};
}

export function beachLanding(point, buildings, obstacles) {
  const local = toMain(point);
  const a = Math.atan2(local.z, local.x);
  // Stop on clear sand, beyond the capsule inset. Avoid trees, pond and huts.
  for (let i = 0; i < 15; i++) {
    const angle = a + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.06;
    for (let inset = 1.15; inset < 4; inset += 0.65) {
      const r = coastRadius(angle) - inset;
      const candidate = {x:r * Math.cos(angle), z:r * Math.sin(angle)};
      if (!isPlayerTrapped(candidate, buildings, obstacles)) return candidate;
    }
  }
  return null;
}
