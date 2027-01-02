// A small finite-difference patch around the bungalows. Vary wave speed with
// depth, reflect at solid cells and damp the outer edge. No GPU readback.
export const PATCH = { x: 10, z: 32, width: 42 };
export function createTides(size, depth) {
  const n = size * size;
  const h = new Float32Array(n),
    v = new Float32Array(n);
  const wet = new Float32Array(n),
    decay = new Float32Array(n);
  for (let j = 1; j < size - 1; j++)
    for (let i = 1; i < size - 1; i++) {
      const d = depth(PATCH.x + (i / (size - 1) - 0.5) * PATCH.width, PATCH.z + (j / (size - 1) - 0.5) * PATCH.width);
      wet[j * size + i] = Math.min(1, Math.max(0, d * 0.55));
      decay[j * size + i] = 0.975 - 0.18 * Math.max(0, 1 - Math.min(i, j, size - 1 - i, size - 1 - j) / 6);
    }
  let elapsed = 0,
    active = 0;
  return {
    h,
    stir(x, z) {
      const i = Math.round(((x - PATCH.x) / PATCH.width + 0.5) * (size - 1));
      const j = Math.round(((z - PATCH.z) / PATCH.width + 0.5) * (size - 1));
      if (i < 3 || j < 3 || i >= size - 3 || j >= size - 3 || !wet[j * size + i]) return false;
      for (let a = -2; a <= 2; a++)
        for (let b = -2; b <= 2; b++) {
          const k = (j + a) * size + i + b;
          if (wet[k]) v[k] = -0.084 * Math.exp(-0.68 * (a * a + b * b));
        }
      active = 240;
      return true;
    },
    step(dt) {
      if (!active) return false;
      elapsed += Math.min(0.1, dt);
      while (elapsed >= 1 / 60 && active) {
        elapsed -= 1 / 60;
        for (let j = 1; j < size - 1; j++)
          for (let i = 1; i < size - 1; i++) {
            const k = j * size + i;
            if (!wet[k]) continue;
            const lap =
              (wet[k - 1] ? h[k - 1] - h[k] : 0) +
              (wet[k + 1] ? h[k + 1] - h[k] : 0) +
              (wet[k - size] ? h[k - size] - h[k] : 0) +
              (wet[k + size] ? h[k + size] - h[k] : 0);
            v[k] = (v[k] + 0.19 * wet[k] * lap) * decay[k];
          }
        for (let k = 0; k < n; k++) h[k] = Math.max(-0.28, Math.min(0.28, (h[k] + v[k]) * 0.99));
        if (!--active) {
          h.fill(0);
          v.fill(0);
          elapsed = 0;
        }
      }
      return true;
    },
  };
}
