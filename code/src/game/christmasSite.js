import { OBSTACLES, SPAWN, circleIntersectsBox, isLand, terrainHeight } from './world.js';

function clear(site, buildings) {
  return isLand(site.x, site.z, site.radius + 0.8)
    && Math.hypot(site.x - SPAWN.x, site.z - SPAWN.z) > site.radius + 1
    && OBSTACLES.every(o => Math.hypot(o.x - site.x, o.z - site.z) > o.radius + site.radius + 0.6)
    && buildings.every(b => !circleIntersectsBox(site, b, b.halfX + 0.5, b.halfZ + 0.5));
}

// Seasonal fixtures are resolved after loading. Old huts take precedence even at the origin.
export function christmasSite(buildings) {
  for (let ring = 0; ring <= 24; ring++) {
    const count = Math.max(1, ring * 6);
    for (let i = 0; i < count; i++) {
      const angle = i * Math.PI * 2 / count;
      const base = { x: ring * 0.5 * Math.sin(angle), z: ring * 0.5 * Math.cos(angle), radius: 1.6, height: 5 };
      if (!clear(base, buildings)) continue;
      const posts = [];
      for (const direction of [0.84, -0.84, 1.57, -1.57, 2.58, -2.58]) {
        const a = direction + 0.55;
        for (const r of [13, 12, 14, 11, 10]) {
          const post = { x: base.x + r * Math.sin(a), z: base.z + r * Math.cos(a), radius: 0.15, height: 2.25 };
          if (!clear(post, buildings) || terrainHeight(post.x, post.z) > 2) continue;
          posts.push(post);
          break;
        }
      }
      return [base, ...posts];
    }
  }
  return [];
}
