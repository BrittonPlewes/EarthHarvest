import * as THREE from 'three';
import type { Vec3 } from '../core/math';

/** Where to look for something in the world. */
export interface Bearing {
  /** Whether it can be seen, with a little room to the edges of the picture. */
  visible: boolean;
  /** Direction on the screen from the ship toward it, in radians. 0 is right, and a quarter turn is down. */
  angle: number;
}

/** Meters along the way to the target. Short enough to be in front of the camera in any direction. */
const STEP = 8;

const from = new THREE.Vector3();
const to = new THREE.Vector3();

/**
 * Far targets can be behind the camera, where the usual projection mirrors them. So the
 * direction is taken from the first few meters of the way there, right below the ship.
 */
export function bearingTo(camera: THREE.PerspectiveCamera, ship: Vec3, target: Vec3): Bearing {
  to.set(target.x, target.y, target.z).applyMatrix4(camera.matrixWorldInverse);
  const inFront = to.z < -camera.near;
  to.applyMatrix4(camera.projectionMatrix);
  const visible = inFront && Math.abs(to.x) < 0.92 && Math.abs(to.y) < 0.88;

  const dx = target.x - ship.x;
  const dz = target.z - ship.z;
  const k = STEP / (Math.hypot(dx, dz) || 1);
  from.set(ship.x, ship.y, ship.z).project(camera);
  to.set(ship.x + dx * k, ship.y, ship.z + dz * k).project(camera);
  return { visible, angle: Math.atan2(from.y - to.y, (to.x - from.x) * camera.aspect) };
}
