import * as THREE from 'three';

// A moored marker makes the pitch and roll of the same patch of water visible.
export function createBuoy(scene, x, z) {
  const root = new THREE.Group();
  scene.add(root);
  const red = new THREE.MeshStandardMaterial({ color: '#e43d27', roughness: 0.42 });
  const white = new THREE.MeshStandardMaterial({ color: '#fff4d6' });
  const iron = new THREE.MeshStandardMaterial({ color: '#263e45', metalness: 0.3 });
  const lamp = new THREE.MeshStandardMaterial({ color: '#ffe985', emissive: '#ffa020' });
  function band(material, y, top, bottom, height) {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(top, bottom, height, 32), material);
    mesh.position.y = y;
    mesh.castShadow = true;
    root.add(mesh);
  }
  band(iron, -0.14, 0.55, 0.35, 0.3);
  band(red, 0.1, 0.56, 0.56, 0.22);
  band(white, 0.26, 0.46, 0.56, 0.1);
  band(red, 0.35, 0.38, 0.46, 0.08);
  band(iron, 0.42, 0.24, 0.24, 0.06);
  band(red, 0.6, 0.16, 0.21, 0.3);
  band(white, 0.9, 0.12, 0.16, 0.3);
  band(red, 1.2, 0.1, 0.12, 0.3);
  band(iron, 1.38, 0.18, 0.18, 0.06);
  band(lamp, 1.52, 0.1, 0.12, 0.22);
  band(red, 1.66, 0.04, 0.14, 0.06);
  const waterline = new THREE.Mesh(new THREE.RingGeometry(0.54, 0.63, 48),
    new THREE.MeshBasicMaterial({ color: '#f5fff3', transparent: true, opacity: 0.55, depthWrite: false }));
  waterline.rotation.x = -Math.PI / 2;
  waterline.renderOrder = 2;
  root.add(waterline);

  const up = new THREE.Vector3(0, 1, 0);
  const normal = new THREE.Vector3();
  const r = 0.5;
  return {
    update(height) {
      root.position.set(x, height(x, z), z);
      normal.set(height(x - r, z) - height(x + r, z), 2 * r, height(x, z - r) - height(x, z + r));
      root.quaternion.setFromUnitVectors(up, normal.normalize());
    },
    dispose() {
      root.removeFromParent();
      root.children.forEach(mesh => mesh.geometry.dispose());
      [red, white, iron, lamp, waterline.material].forEach(material => material.dispose());
    },
  };
}
