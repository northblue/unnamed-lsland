import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Shape the rings of a swept tube before merging the static parts. The
// profile is sampled by distance along the bend, including around the claw.
function sweep(points, steps, sides, profile) {
  const path = new THREE.CatmullRomCurve3(points);
  const shape = new THREE.TubeGeometry(path, steps, 1, sides);
  const { position, normal } = shape.attributes;
  const colors = [];
  for (let row = 0; row <= steps; row++) {
    const t = row / steps;
    const center = path.getPointAt(t);
    const [radius, tint] = profile(t);
    for (let j = 0; j <= sides; j++) {
      const i = row * (sides + 1) + j;
      position.setXYZ(i, center.x + radius * normal.getX(i),
        center.y + radius * normal.getY(i), center.z + radius * normal.getZ(i));
      colors.push(tint.r, tint.g, tint.b);
    }
  }
  shape.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  shape.computeVertexNormals();
  // TubeGeometry duplicates each ring's UV seam. Share the tapered normal
  // there as well so a highlight can travel around a claw without a crease.
  const seam = new THREE.Vector3(), other = new THREE.Vector3();
  for (let i = 0; i < normal.count; i += sides + 1) {
    seam.fromBufferAttribute(normal, i).add(other.fromBufferAttribute(normal, i + sides)).normalize();
    normal.setXYZ(i, seam.x, seam.y, seam.z);
    normal.setXYZ(i + sides, seam.x, seam.y, seam.z);
  }
  return shape;
}

export function createMacawFeet() {
  const feet = new THREE.Group();
  feet.name = 'macaw-gripping-feet';
  const skin = [], claws = [];
  const V = THREE.Vector3;
  const slate = new THREE.Color('#49576a'), silver = new THREE.Color('#95a3b4');
  const horn = new THREE.Color('#344155'), tip = new THREE.Color('#18202c');

  for (const side of [-1, 1]) {
    const x = side * 0.06;
    // A backwards hock, narrowing shank and padded sole keep the two sets
    // of opposing toes connected even when viewed from beneath the bird.
    skin.push(sweep([
      new V(x, 0.153, 0.018), new V(x * 1.08, 0.094, 0.028),
      new V(x, 0.047, 0.007), new V(x, 0.022, 0),
    ], 20, 10, t => {
      const radius = 0.019 + 0.011 * (1 - t) ** 3 + 0.005 * t ** 6;
      const ridge = Math.cos(14 * Math.PI * t);
      return [radius + 0.0009 * ridge, slate.clone().lerp(silver, 0.5 * t + 0.1 * ridge + 0.12)];
    }));
    const pad = new THREE.SphereGeometry(1, 12, 8).scale(0.029, 0.02, 0.027).translate(x, 0.028, 0);
    const padColor = new THREE.Float32BufferAttribute(new Float32Array(pad.attributes.position.count * 3), 3);
    const tint = slate.clone().lerp(silver, 0.56);
    for (let i = 0; i < padColor.count; i++) padColor.setXYZ(i, tint.r, tint.g, tint.b);
    pad.setAttribute('color', padColor);
    skin.push(pad);

    // The perch runs along X. Each toe hugs its 38 mm radius, then the
    // pointed nail curls under the wood. Stagger the lengths within a pair.
    for (const direction of [-1, 1]) for (const spread of [-1, 1]) {
      const bend = 1.73 - direction * 0.12 + side * spread * 0.1;
      const around = (angle, radius, offset) =>
        new V(x + spread * offset, -0.03 + radius * Math.cos(angle), direction * radius * Math.sin(angle));
      const toe = Array.from({ length: 9 }, (_, i) => {
        const t = i / 8;
        return around(bend * t, 0.049 - 0.004 * t, 0.011 + 0.01 * Math.sin(t * 1.8));
      });
      skin.push(sweep(toe, 22, 10, t => {
        const joint = Math.sin(3 * Math.PI * t) ** 2;
        const radius = 0.012 - 0.004 * t + 0.0017 * joint;
        return [radius, slate.clone().lerp(silver, 0.3 + 0.44 * joint)];
      }));
      claws.push(sweep([
        around(bend - 0.06, 0.045, 0.021), around(bend + 0.2, 0.046, 0.021),
        around(bend + 0.48, 0.043, 0.02), around(bend + 0.74, 0.037, 0.017),
      ], 10, 8, t => [0.0082 * (1 - t ** 1.5) + 0.00015, horn.clone().lerp(tip, t)]));
    }
  }
  feet.userData.toeCount = claws.length;
  function batch(name, parts, roughness) {
    const mesh = new THREE.Mesh(mergeGeometries(parts), new THREE.MeshStandardMaterial({ vertexColors: true, roughness }));
    mesh.name = name;
    feet.add(mesh);
    parts.forEach(part => part.dispose());
  }
  batch('macaw-toes', skin, 0.77);
  batch('macaw-talons', claws, 0.37);
  return feet;
}
