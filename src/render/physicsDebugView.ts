import type RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';

/** Wireframe of the physics world, for debugging. */
export function createPhysicsDebugView(scene: THREE.Object3D) {
  const lines = new THREE.LineSegments(
    new THREE.BufferGeometry(),
    new THREE.LineBasicMaterial({ vertexColors: true, depthTest: false, transparent: true }),
  );
  lines.frustumCulled = false;
  lines.visible = false;
  scene.add(lines);
  return {
    toggle: (): void => void (lines.visible = !lines.visible),
    update(world: RAPIER.World): void {
      if (!lines.visible) return;
      const { vertices, colors } = world.debugRender();
      lines.geometry.dispose();
      lines.geometry = new THREE.BufferGeometry();
      lines.geometry.setAttribute('position', new THREE.BufferAttribute(vertices, 3));
      lines.geometry.setAttribute('color', new THREE.BufferAttribute(colors, 4));
    },
  };
}
