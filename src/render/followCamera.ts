import * as THREE from 'three';
import { SHIP } from '../config/ship';
import { VIEW } from '../config/view';
import { zoomOut } from './device';
import { clamp01, lerp, type Vec2, type Vec3 } from '../core/math';

/** Fixed-angle 3/4 camera that follows the ship. */
export function createFollowCamera() {
  const c = VIEW.camera;
  const camera = new THREE.PerspectiveCamera(c.fov, 1, 1, 400);
  const focus = new THREE.Vector3();
  const offset = new THREE.Vector3(
    Math.sin(c.yaw) * Math.cos(c.pitch),
    Math.sin(c.pitch),
    Math.cos(c.yaw) * Math.cos(c.pitch),
  );
  let distance: number = c.distance;

  return {
    camera,
    /** How much farther away the camera stands because of the wider view on phones. */
    extraDistance: (): number => distance * (1 - 1 / zoomOut),
    resize(width: number, height: number): void {
      camera.aspect = width / height;
      // Narrow screens see less to the sides, so pull back.
      distance = lerp(c.portraitDistance, c.distance, clamp01((camera.aspect - 0.5) / 0.9)) * zoomOut;
      camera.updateProjectionMatrix();
    },
    /** `snap` jumps straight to the ship, for the start of a level. */
    update({ x, y, z }: Vec3, vel: Vec2, dt: number, snap = false): void {
      const ease = snap ? 1 : 1 - Math.exp(-c.follow * dt);
      focus.x += (x + vel.x * c.lead - focus.x) * ease;
      focus.z += (z + vel.z * c.lead - focus.z) * ease;
      // Look at a point between the ship and the ground, following the hills.
      focus.y += (y - SHIP.altitude + c.lookHeight - focus.y) * (snap ? 1 : 1 - Math.exp(-c.followHeight * dt));
      camera.position.copy(focus).addScaledVector(offset, distance);
      camera.lookAt(focus);
      camera.updateMatrixWorld();
    },
  };
}
