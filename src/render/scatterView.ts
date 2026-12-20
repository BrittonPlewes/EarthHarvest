import * as THREE from 'three';
import { dist2d, type Vec2 } from '../core/math';
import { drawDistance } from './device';
import { instanced } from './geometry';

/** How far the ship flies before working out again what is near it. */
const REDRAW_AFTER = 8;

/** One model in a great many places that never change. Only those near the ship are drawn. */
export function createScatter(scene: THREE.Object3D, geometry: THREE.BufferGeometry, material: THREE.Material, places: readonly THREE.Matrix4[], options: { shadow: boolean; reach?: number }) {
  const mesh = instanced(geometry, material, Math.max(1, places.length));
  mesh.castShadow = options.shadow;
  mesh.count = 0;
  scene.add(mesh);
  const spots = places.map((matrix) => ({ matrix, x: matrix.elements[12], z: matrix.elements[14] }));
  const drawn = { x: Infinity, z: Infinity };
  return {
    update(focus: Vec2): void {
      if (dist2d(drawn, focus) < REDRAW_AFTER) return;
      drawn.x = focus.x;
      drawn.z = focus.z;
      const reach = Math.min(options.reach ?? Infinity, drawDistance()) + REDRAW_AFTER;
      let n = 0;
      for (const s of spots) if (dist2d(s, focus) < reach) mesh.setMatrixAt(n++, s.matrix);
      mesh.count = n;
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}
