import { Vector3 } from 'three';
import { ISLES, nearbyDeck, villaPoint } from './lagoon.js';

// Look across the two near beaches at the park, leaving sky above all three.
export function fireworksView(aspect) {
  const target = new Vector3(0, 16, 0);
  const offset = new Vector3(0, 25, 100).multiplyScalar(Math.max(1, 1.11 / aspect));
  return { target, offset };
}

// Walk and swim share one orbit. Moving its centre translates both ends of the
// sight line, so a step across the beach never changes pitch, yaw or zoom.
export function createIslandView(camera, controls) {
  const lastTarget = new Vector3();
  const delta = new Vector3();
  const player = new Vector3();
  let follow = false;
  let freePan = false;

  function place(target, offset) {
    controls.target.copy(target);
    camera.position.copy(target).add(offset);
    controls.update();
    lastTarget.copy(controls.target);
  }

  function update(s, playerY, dt, preset, reducedMotion) {
    const aspect = Math.max(0.38, camera.aspect);
    const portrait = Math.max(1, 1 / aspect);
    const home = ISLES[s.home];
    player.set(s.x, playerY + 0.9, s.z);
    controls.enablePan = true;
    controls.screenSpacePanning = true;
    controls.maxTargetRadius = 65;
    controls.minDistance = 2.4;
    controls.maxDistance = 220 * portrait;

    if (preset) {
      follow = preset === 'focus' || s.mode === 'swim' || s.mode === 'bridge';
      freePan = false;
      if (preset === 'overhead') {
        const center = s.mode === 'swim' || s.mode === 'bridge' ? player : new Vector3(home.x, 0.8, home.z);
        place(center, new Vector3(0, 60, 1.5).multiplyScalar(portrait));
      } else if (preset === 'fir' && s.home === 0) {
        place(new Vector3(home.x, 8.5, home.z), new Vector3(12, 7, 25).multiplyScalar(Math.max(1, 0.68 / aspect)));
      } else if (follow) {
        const deck = nearbyDeck(s);
        const angle = preset === 'focus' ? controls.getAzimuthalAngle() : deck >= 0 ? villaPoint(deck).angle : 0;
        const offset = new Vector3(11 * Math.sin(angle), 7, 11 * Math.cos(angle));
        place(player, offset.multiplyScalar(Math.sqrt(portrait)));
      } else {
        const y = s.home === 2 ? 3 : 5;
        place(new Vector3(home.x, y, home.z), new Vector3(7, 21, 41).multiplyScalar(portrait));
      }
      return;
    }

    // OrbitControls changes the target only for a pan. Keep that framing until
    // the player explicitly asks to follow again. Allow aiming up at the crown.
    if (lastTarget.distanceToSquared(controls.target) > 1e-8) {
      freePan = true;
      const y = Math.max(0.5, Math.min(24, controls.target.y));
      camera.position.y += y - controls.target.y;
      controls.target.y = y;
    }
    if (s.moving) follow = true;
    if (follow && !freePan) {
      delta.subVectors(player, controls.target);
      if (!reducedMotion) delta.multiplyScalar(1 - Math.exp(-6 * dt));
      controls.target.add(delta);
      camera.position.add(delta);
    }
    lastTarget.copy(controls.target);
  }
  return {
    update,
    getView: () => ({ position: camera.position.clone(), target: controls.target.clone(), follow, freePan }),
    restore(view) {
      follow = view.follow;
      freePan = view.freePan;
      place(view.target, delta.subVectors(view.position, view.target));
    },
    resume(target, offset) {
      follow = true;
      freePan = false;
      controls.enablePan = true;
      controls.minDistance = 2.4;
      controls.maxDistance = 220 * Math.max(1, 1 / camera.aspect);
      place(target, offset);
    },
  };
}
