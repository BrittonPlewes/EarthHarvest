import * as THREE from 'three';
import type { Quat, Vec3 } from '../core/math';

interface Moving {
  pos: Vec3;
  prevPos: Vec3;
  rot: Quat;
  prevRot: Quat;
}

const next = new THREE.Quaternion();

/** Smooth position and rotation between the last two physics steps. */
export function interpolate(e: Moving, alpha: number, pos: THREE.Vector3, rot: THREE.Quaternion): void {
  pos.set(e.prevPos.x, e.prevPos.y, e.prevPos.z).lerp(e.pos, alpha);
  rot.set(e.prevRot.x, e.prevRot.y, e.prevRot.z, e.prevRot.w);
  rot.slerp(next.set(e.rot.x, e.rot.y, e.rot.z, e.rot.w), alpha);
}
