import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// All sculpted pieces share the same indexed layout. Colour is baked at
// construction so neither feathers nor markings need per-frame updates.
export function surface(rows, cols, sample, wrap = false) {
  const positions = [], colors = [], indices = [];
  const stride = wrap ? cols : cols + 1;
  for (let row = 0; row <= rows; row++) {
    for (let col = 0; col < stride; col++) {
      const [x, y, z, color] = sample(row / rows, col / cols);
      positions.push(x, y, z);
      colors.push(color.r, color.g, color.b);
      if (row === rows || col === cols) continue;
      const k = row * stride + col, next = row * stride + (col + 1) % stride;
      indices.push(k, next, k + stride, next, next + stride, k + stride);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

export function oval(x, y, z, rx, ry, rz, tint, segments = 20) {
  const c = new T.Color(tint);
  return surface(segments / 2, segments, (v, u) => {
    const a = u * 2 * Math.PI, b = (v - 0.5) * Math.PI;
    return [x + rx * Math.cos(b) * Math.sin(a), y + ry * Math.sin(b), z + rz * Math.cos(b) * Math.cos(a), c];
  }, true);
}

export function batch(parent, name, parts, material) {
  const geometry = mergeGeometries(parts);
  for (const part of parts) part.dispose();
  const mesh = new T.Mesh(geometry, material);
  mesh.name = name;
  parent.add(mesh);
  return mesh;
}
