import * as T from 'three';
import { createMacawFeet } from './macawFeet.js';
import { macawHead } from './macawHead.js';
import { mantle, tailFan, wing } from './macawPlumage.js';

export function createParrotModel() {
  const root = new T.Group(), body = new T.Group();
  root.name = 'scarlet-macaw';
  const surface = { vertexColors: true, side: T.DoubleSide };
  const materials = {
    feather: new T.MeshStandardMaterial({ ...surface, roughness: 0.81 }),
    horn: new T.MeshStandardMaterial({ ...surface, roughness: 0.36 }),
    glint: new T.MeshBasicMaterial({ ...surface, toneMapped: false }),
  };
  const feet = createMacawFeet();
  root.add(body, feet);
  mantle(body, materials.feather);
  const tail = tailFan(body, materials.feather);
  const wings = [-1, 1].map(side => wing(body, materials.feather, side));
  const { head, eyes, jaw } = macawHead(body, materials);
  const resources = new Set();
  root.traverse(node => {
    if (!node.isMesh) return;
    node.castShadow = node.receiveShadow = node.material !== materials.glint;
    resources.add(node.geometry);
    resources.add(node.material);
  });

  function update(time, { reduceMotion = false, daylight = 1, chat = 'idle', flight = 0, flightTime = 0 } = {}) {
    const t = reduceMotion ? 0 : time;
    // Compensate for the cool moonlight in close-ups without adding a scene light.
    const night = 1 - daylight;
    materials.feather.color.setRGB(1 + 1.85 * night, 1 + 0.67 * night, 1 + 0.25 * night);
    materials.horn.color.copy(materials.feather.color);
    const preen = reduceMotion || chat !== 'idle' || flight > 0 ? 0 :
      Math.sin(Math.PI * T.MathUtils.clamp((t % 23 - 14) / 4, 0, 1)) ** 2;
    const thinking = !reduceMotion && chat === 'thinking';
    const talk = !reduceMotion && chat === 'speaking' ? Math.max(0, Math.sin(t * 13)) : 0;
    const flap = reduceMotion ? 0 : Math.sin(flightTime * 28);
    head.rotation.set(
      -preen * 0.54 + flight * 0.44 - talk * 0.032,
      thinking ? Math.sin(t * 0.7) * 0.08 : Math.sin(t * 0.43) * 0.18 * (1 - preen) + preen * 1.15,
      thinking ? 0.12 + Math.sin(t * 1.2) * 0.05 : Math.sin(t * 0.7) * 0.054 + preen * 0.27
    );
    body.scale.y = 1 + Math.sin(t * 1.8) * 0.008;
    body.rotation.x = -flight * 0.55;
    tail.rotation.x = -0.37 - flight * 0.53;
    tail.rotation.z = Math.sin(t * 0.7) * 0.028;
    feet.rotation.x = -flight * 0.86;
    wings.forEach((joint, i) => {
      const side = i === 0 ? -1 : 1;
      joint.rotation.z = side * (preen * 0.1 + flight * (1.43 + flap * 0.69));
      joint.rotation.y = -side * preen * 0.13;
    });
    const blink = T.MathUtils.smoothstep(Math.abs(t % 4.7 - 2.38), 0.016, 0.118);
    const opening = daylight < 0.15 && chat === 'idle' && !flight ? 0.13 : 0.055 + 0.945 * blink;
    for (const eye of eyes) eye.scale.y = reduceMotion ? 1 : opening;
    jaw.rotation.x = reduceMotion || chat !== 'speaking' ? 0 : -(0.05 + talk * 0.23);
  }

  update(0);
  return {
    root, update,
    dispose() {
      root.removeFromParent();
      for (const item of resources) item.dispose();
    },
  };
}
