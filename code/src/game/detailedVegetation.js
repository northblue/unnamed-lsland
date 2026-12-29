import * as THREE from 'three';
import { ThreeJSTreeGen, createMeshLOD } from 'threejs-tree-gen';
import { terrainHeight } from './world.js';

// Generate once per species. The small meshes share maps, materials and wind uniforms.
const branching = { branches: 12, forks: 5, density: 1.6, leafSize: 0.64 };
const recipes = {
  broadleaf: { species: 'Mango', seed: 231, ...branching, leaf: '#589653', tips: '#bedd68', spread: 0.43, start: 0.31 },
  umbrella: { species: 'Indian Almond', seed: 79, ...branching, leaf: '#68a63e', tips: '#d2c961', spread: 0.46, start: 0.38 },
  flower: { species: 'Bird of Paradise', seed: 116 },
  foliage: { species: 'Monstera', seed: 52 },
};

// Keep birds on a real branch even when the silhouette changes.
function findPerch(geometry, height) {
  const vertices = geometry.getAttribute('position');
  const target = new THREE.Vector3(0.21, 0.46, 0).multiplyScalar(height);
  const point = new THREE.Vector3(), best = new THREE.Vector3();
  let distance = Infinity;
  for (let i = 0; i < vertices.count; i++) {
    point.fromBufferAttribute(vertices, i);
    const d = point.distanceToSquared(target);
    if (d < distance) { best.copy(point); distance = d; }
  }
  return best;
}

function makeTemplate(recipe) {
  const source = new ThreeJSTreeGen({ ...recipe, resolution: 128 });
  let model;
  try {
    model = createMeshLOD(source, recipe.branches ? 0.06 : 0.16);
    const height = source.bounds.max.y;
    const perch = recipe.branches ? findPerch(model.children[0].geometry, height) : null;
    return {
      perch,
      instantiate(size, angle) {
        const copy = model.clone();
        copy.name = recipe.species;
        copy.scale.setScalar(size / height);
        copy.rotation.y = angle;
        // Mesh.clone does not copy the leaf cutouts used in shadow passes.
        copy.children.forEach((mesh, i) => {
          mesh.customDepthMaterial = model.children[i].customDepthMaterial;
          mesh.customDistanceMaterial = model.children[i].customDistanceMaterial;
        });
        return copy;
      },
      update: (time, reduced) => source.updateWind(reduced ? 0 : time, reduced ? 0 : 0.45),
      dispose() { model.dispose(); source.dispose(); },
    };
  } catch (error) {
    model?.dispose();
    source.dispose();
    throw error;
  }
}

export async function createDetailedVegetation(views, signal) {
  const templates = {}, trees = [];
  function dispose() {
    for (const { root, original, detail } of trees) {
      detail.removeFromParent();
      for (const child of original) child.visible = true;
      delete root.userData.perch;
    }
    for (const template of Object.values(templates)) template.dispose();
  }
  try {
    for (const [kind, recipe] of Object.entries(recipes)) {
      // Give the island a chance to render between species on slower devices.
      await new Promise(resolve => setTimeout(resolve, 0));
      signal.throwIfAborted();
      templates[kind] = makeTemplate(recipe);
    }
    for (const [id, root] of views) {
      const template = templates[root.userData.treeKind];
      if (!template) continue; // Coconut palms keep their existing fronds and perches.
      const angle = trees.length * 2.4;
      const tree = template.instantiate(4.1 + 0.38 * Math.sin(angle), angle);
      const perch = template.perch.clone().multiply(tree.scale).applyQuaternion(tree.quaternion);
      const detail = new THREE.Group();
      detail.name = 'detailed-vegetation';
      detail.add(tree);
      // Keep decorative plants in the scenic groves, clear of harvest/build sites.
      if (id.startsWith('grove:')) {
        const { x, y, z } = root.position;
        const facing = 2.25 + 0.45 * Math.sin(angle);
        for (const [plant, size, theta] of [[templates.flower, 1.28, facing], [templates.foliage, 0.78, facing + 1.85]]) {
          const dx = 0.83 * Math.cos(theta), dz = 0.83 * Math.sin(theta);
          const dy = terrainHeight(x + dx, z + dz) - y;
          if (Math.abs(dy) > 0.35) continue;
          const shrub = plant.instantiate(size, theta);
          shrub.position.set(dx, dy - 0.025, dz);
          detail.add(shrub);
        }
      }
      trees.push({ root, original: [...root.children], detail, perch });
      root.add(detail);
    }
  } catch (error) {
    dispose();
    throw error;
  }
  return {
    setEnabled(enabled) {
      for (const { root, original, detail, perch } of trees) {
        for (const child of original) child.visible = !enabled;
        detail.visible = enabled;
        if (enabled) root.userData.perch = perch;
        else delete root.userData.perch;
      }
    },
    update(time, reduced) {
      for (const template of Object.values(templates)) template.update(time, reduced);
    },
    dispose,
  };
}
