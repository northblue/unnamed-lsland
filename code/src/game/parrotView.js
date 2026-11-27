import * as THREE from 'three';
import { createParrotModel } from './parrotModel.js';
import { PARROT_PERCH, terrainHeight } from './world.js';

export function createParrotView(scene) {
  const root=new THREE.Group();root.name='parrot-tree-perch';scene.add(root);
  const {x,z,height}=PARROT_PERCH,y=terrainHeight(x-.75,z)+height;
  // Grow a small side branch from the existing scenery tree, keeping its original collider.
  const curve=new THREE.CatmullRomCurve3([new THREE.Vector3(x-.75,y-.40,z),new THREE.Vector3(x-.35,y-.06,z),new THREE.Vector3(x+.32,y-.045,z)]);
  const geometry=new THREE.TubeGeometry(curve,20,.038,10,false),material=new THREE.MeshStandardMaterial({color:'#8a694d',roughness:1});
  const branch=new THREE.Mesh(geometry,material);root.add(branch);
  const bird=createParrotModel();bird.root.position.set(x,y,z);bird.root.rotation.y=-2.1;root.add(bird.root);
  return {root,update(time,daylight,reduceMotion){bird.update(time,{daylight,reduceMotion});},dispose(){bird.dispose();root.removeFromParent();geometry.dispose();material.dispose();}};
}
