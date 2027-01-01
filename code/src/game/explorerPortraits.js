import * as THREE from 'three';
import { createExplorerModel } from './explorerModel.js';

// Photograph the same models as the island, on demand, without moving the player
// or allocating a second WebGL context. The picker keeps only the two images.
export function explorerPortraits(renderer) {
  const size = 384;
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-.48,.48,.48,-.48,.1,10);
  camera.position.set(0,1.34,-3);
  camera.lookAt(0,1.20,0);
  const key = new THREE.DirectionalLight('#fff0d7', 2.15);
  key.position.set(2,3,-3);
  const rim = new THREE.DirectionalLight('#ffe0bb', 2.6);
  rim.position.set(-3,3,2);
  const model = createExplorerModel();
  scene.add(model.root, key, rim, new THREE.HemisphereLight('#fffdf5','#ffe6de',1.55));
  // Render above display resolution. Avoid multisample resolve buffers, since
  // reading back the first portrait can leave the resolved framebuffer bound.
  const target = new THREE.WebGLRenderTarget(size,size,{colorSpace: THREE.SRGBColorSpace});
  const previous = renderer.getRenderTarget();
  const alpha = renderer.getClearAlpha();
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const context = canvas.getContext('2d');
  const pixels = new Uint8Array(size*size*4);
  const portraits = {};
  try {
    renderer.setClearAlpha(0);
    for (const id of ['boy','girl']) {
      model.setAppearance(id);
      model.root.rotation.y = id === 'girl' ? -.19 : .19;
      renderer.setRenderTarget(target);
      renderer.render(scene,camera);
      renderer.setRenderTarget(previous);
      renderer.readRenderTargetPixels(target,0,0,size,size,pixels);
      const image = context.createImageData(size,size);
      for (let y=0; y<size; y++) {
        const start = (size-y-1)*size*4;
        image.data.set(pixels.subarray(start,start+size*4),y*size*4);
      }
      context.putImageData(image,0,0);
      portraits[id] = canvas.toDataURL();
    }
    return portraits;
  } finally {
    renderer.setRenderTarget(previous);
    renderer.setClearAlpha(alpha);
    target.dispose();
    model.dispose();
  }
}
