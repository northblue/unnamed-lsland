// The stick and keyboard both use screen axes. Up is positive forward.
export function stickVector(dx, dy, radius) {
  const distance = Math.hypot(dx, dy);
  if (radius <= 0 || distance <= radius * 0.15) return { x: 0, z: 0 };
  const scale = Math.min(1, (distance / radius - 0.15) / 0.85) / distance;
  return { x: dx * scale, z: -dy * scale };
}

export function movement(keys, stick) {
  const horizontal = Number(keys.has('KeyD') || keys.has('ArrowRight')) - Number(keys.has('KeyA') || keys.has('ArrowLeft'));
  const forward = Number(keys.has('KeyW') || keys.has('ArrowUp')) - Number(keys.has('KeyS') || keys.has('ArrowDown'));
  return horizontal || forward ? { x: horizontal, z: forward } : stick;
}

// The label and the action taken on the next frame must share the same priority.
export function nearbyAction({ diving, surfing, basketball, supplies, target, bridge }) {
  if (bridge && !diving?.active && !surfing?.active) return 'bridge';
  if (diving?.active || diving?.nearby) return 'dive';
  if (surfing?.active || surfing?.nearby) return 'surf';
  if (basketball?.held) return 'drop';
  if (basketball?.canPickup) return 'pickup';
  if (supplies?.nearby) return 'salvage';
  return target?.remaining ? target.type : null;
}
