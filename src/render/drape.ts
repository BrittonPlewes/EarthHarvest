import * as THREE from 'three';
import type { Terrain } from '../world/terrain';

/** Moves a flat, ground-hugging shape to (x, z) and bends it to follow the surface. */
export function createDrape(mesh: THREE.Mesh, terrain: Terrain, lift: number): (x: number, z: number) => void {
  const position = mesh.geometry.getAttribute('position');
  mesh.frustumCulled = false; // its bounds change all the time
  return (x, z) => {
    mesh.position.set(x, 0, z);
    for (let i = 0; i < position.count; i++) {
      position.setY(i, terrain.surfaceAt(x + position.getX(i), z + position.getZ(i)) + lift);
    }
    position.needsUpdate = true;
  };
}
