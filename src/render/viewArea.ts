import * as THREE from 'three';
import { VIEW } from '../config/view';
import type { Vec3 } from '../core/math';
import { isTouchDevice } from './device';

/** Long shadows near sunset are followed this far. */
const MAX_SHADOW = 45;

/** What the camera can see right now, so that nothing else has to be drawn. */
export interface ViewArea {
  /** Where the ship is. */
  ship: THREE.Vector3;
  /** Goes up whenever the view has changed enough to look again at which unmoving things are in it. */
  version: number;
  /**
   * Whether something is in the picture, or its shadow is. `size` is how far it reaches from its middle.
   * Say `lasting` if the answer will be used until the next `version`.
   */
  sees(p: Vec3, size: number, height: number, lasting?: boolean): boolean;
  update(camera: THREE.PerspectiveCamera, ship: Vec3, toLight: THREE.Vector3 | null, distance?: number): void;
}

export function createViewArea(): ViewArea {
  const frustum = new THREE.Frustum();
  const matrix = new THREE.Matrix4();
  const marked = { at: new THREE.Vector3(Infinity, 0, 0), aspect: 0, shadow: new THREE.Vector3() };
  /** How far a shadow reaches, sideways and down, for each meter of height. */
  const shadow = new THREE.Vector3();
  const spot = new THREE.Vector3();
  let reach = 0;
  // The near and far sides don't matter: distance is checked on its own.
  const inside = (margin: number): boolean => {
    for (let i = 0; i < 4; i++) if (frustum.planes[i]!.distanceToPoint(spot) < -margin) return false;
    return true;
  };
  const area: ViewArea = {
    ship: new THREE.Vector3(),
    version: 0,
    sees({ x, y, z }, size, height, lasting = false) {
      const margin = size + (lasting ? VIEW.redrawAfter * 1.5 : 1);
      if (Math.hypot(x - area.ship.x, z - area.ship.z) > reach + margin) return false;
      spot.set(x, y + height / 2, z);
      if (inside(margin + height / 2)) return true;
      if (shadow.lengthSq() === 0 || height === 0) return false;
      // The shadow, checked in steps that are small enough to miss nothing.
      const length = Math.min(MAX_SHADOW, shadow.length() * height);
      const steps = Math.ceil(length / (margin * 2));
      for (let i = 1; i <= steps; i++) {
        spot.set(x, y, z).addScaledVector(shadow, (length / shadow.length()) * (i / steps));
        if (inside(margin)) return true;
      }
      return false;
    },
    update(camera, ship, toLight, distance = 0) {
      area.ship.set(ship.x, ship.y, ship.z);
      frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      reach = Math.max(distance, isTouchDevice && camera.aspect > 1 ? VIEW.touch.sidewaysDrawDistance : VIEW.drawDistance);
      if (toLight) shadow.set(-toLight.x, 0, -toLight.z).divideScalar(Math.max(0.05, toLight.y));
      else shadow.set(0, 0, 0);
      const moved = camera.position.distanceTo(marked.at) > VIEW.redrawAfter;
      if (!moved && camera.aspect === marked.aspect && shadow.distanceTo(marked.shadow) < 0.3) return;
      marked.at.copy(camera.position);
      marked.aspect = camera.aspect;
      marked.shadow.copy(shadow);
      area.version++;
    },
  };
  return area;
}
