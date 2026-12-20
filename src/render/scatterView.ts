import * as THREE from 'three';
import { dist2d } from '../core/math';
import { instanced } from './geometry';
import type { ViewArea } from './viewArea';

interface ScatterOptions {
  shadow: boolean;
  /** Only drawn this close to the ship. */
  reach?: number;
  /** How far each reaches from its middle, and how tall it is. */
  size: number;
  height: number;
}

/** One model in a great many places that never change. Only those in the picture are drawn. */
export function createScatter(scene: THREE.Object3D, geometry: THREE.BufferGeometry, material: THREE.Material, places: readonly THREE.Matrix4[], { shadow, reach = Infinity, size, height }: ScatterOptions) {
  const mesh = instanced(geometry, material, Math.max(1, places.length));
  mesh.castShadow = shadow;
  mesh.count = 0;
  scene.add(mesh);
  const spots = places.map((matrix) => ({ matrix, x: matrix.elements[12], y: matrix.elements[13], z: matrix.elements[14] }));
  let version = -1;
  return {
    update(view: ViewArea): void {
      if (version === view.version) return;
      version = view.version;
      let n = 0;
      for (const s of spots) if (dist2d(s, view.ship) < reach && view.sees(s, size, shadow ? height : 0, true)) mesh.setMatrixAt(n++, s.matrix);
      mesh.count = n;
      mesh.visible = n > 0;
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}
