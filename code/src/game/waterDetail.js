export const DEFAULT_WATER_DETAIL = 60;

// Whole cycles keep opposite edges seamless. Different headings, phases and
// wavelengths prevent two crossing wave trains from dominating the surface.
const bands = [
  // x, y, slope, phase in radians
  [1, 4, .14, 1.2], [-3, 5, .13, 3.7], [4, 3, .12, 5.1],
  [-5, 1, .11, 2.5], [2, 7, .10, .6], [7, -4, .09, 4.6],
  [-4, 9, .08, 3.1], [8, 5, .07, 1.8], [11, -2, .06, 5.8],
  [5, 13, .05, 2.1],
];

export function waterNormalPixels(size) {
  const pixels = new Uint8Array(size * size * 4);
  const slopes = new Float32Array(size * size * 2);
  // A given band has only 'size' distinct phases. Compute them once at startup.
  const cycle = new Float32Array(size);
  for (const [kx, ky, amplitude, phase] of bands) {
    const scale = amplitude / Math.hypot(kx, ky);
    for (let i = 0; i < size; i++) cycle[i] = scale * Math.cos(i * 2 * Math.PI / size + phase);
    for (let y = 0, i = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const wave = cycle[((kx * x + ky * y) % size + size) % size];
        slopes[i++] += kx * wave;
        slopes[i++] += ky * wave;
      }
    }
  }
  for (let i = 0; i < slopes.length; i += 2) {
    const dx = slopes[i], dy = slopes[i + 1];
    const scale = 127.5 / Math.sqrt(1 + dx * dx + dy * dy);
    pixels[i * 2] = Math.round(127.5 - dx * scale);
    pixels[i * 2 + 1] = Math.round(127.5 - dy * scale);
    pixels[i * 2 + 2] = Math.round(127.5 + scale);
    pixels[i * 2 + 3] = 255;
  }
  return pixels;
}
