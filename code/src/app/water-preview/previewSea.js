import { createSea } from '../../vendor/wateryjs/offshore/sea.js';

// Keep the island's fixed XZ mesh. With horizontal chop disabled the vertical
// displacement is already the water height at the requested world coordinate.
export function createPreviewSea() {
  const sea = createSea({
    seed: 6138, depth: 2.5,
    swell: { height: 0.9, period: 3.75, count: 6, chop: 0 },
    wind: { height: 0.3, period: 2.4, count: 5, chop: 0 },
    chop: { count: 0 }, detail: { count: 0 },
  });
  let enabled = true;
  return {
    configure(mode, strength) {
      enabled = mode === 'watery';
      sea.scale = strength;
    },
    sampleWave(x, z, time) {
      return enabled ? sea.displace(x, z, time).y : undefined;
    },
  };
}
