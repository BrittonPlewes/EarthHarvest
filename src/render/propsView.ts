import * as THREE from 'three';
import { PROPS, type PropId } from '../config/props';
import type { Liftable } from '../entities/liftable';
import { at, drawn, instanced, merged, painted } from './geometry';
import { modelMaterial } from './modelMaterial';
import { dumpster } from './models/city';
import { hayBale } from './models/farm';
import { canister, cube, fuelTank, idol, meteorite, orb, septicTank } from './models/specials';
import { interpolate } from './interpolate';

/** A box of half-size 1 with chunky edges. Instances scale it to their real size. */
function boxGeometry(panel: number, trim: number): THREE.BufferGeometry {
  const parts = [painted(new THREE.BoxGeometry(1.84, 1.84, 1.84), panel)];
  for (const a of [-0.88, 0.88]) {
    for (const b of [-0.88, 0.88]) {
      parts.push(painted(new THREE.BoxGeometry(2, 0.24, 0.24), trim, at(0, a, b)));
      parts.push(painted(new THREE.BoxGeometry(0.24, 2, 0.24), trim, at(a, 0, b)));
      parts.push(painted(new THREE.BoxGeometry(0.24, 0.24, 2), trim, at(a, b, 0)));
    }
  }
  return merged(parts);
}

/** Each fits in a box of half-size 1. */
const MODELS: Record<PropId, () => THREE.BufferGeometry> = {
  crate: () => boxGeometry(0xc98d4b, 0x8a5a2c),
  cargoBox: () => boxGeometry(0x3f8f8a, 0xe8c14a),
  hayBale,
  dumpster,
  fuelTank,
  septicTank,
  canister,
  meteorite,
  cube,
  orb,
  idol,
};

export function createPropsView(scene: THREE.Object3D, capacity: number) {
  const material = modelMaterial();
  const ids = Object.keys(PROPS) as PropId[];
  const meshes = ids.map((id) => {
    const mesh = instanced(MODELS[id](), material, capacity);
    scene.add(mesh);
    return { id, mesh };
  });
  const pos = new THREE.Vector3();
  const rot = new THREE.Quaternion();
  const scale = new THREE.Vector3();
  const matrix = new THREE.Matrix4();

  return {
    update(items: readonly Liftable[], alpha: number): void {
      for (const { id, mesh } of meshes) {
        let n = 0;
        for (const item of items) {
          if (item.kind !== 'prop' || item.prop !== id) continue;
          interpolate(item, alpha, pos, rot);
          mesh.setMatrixAt(n++, matrix.compose(pos, rot, scale.setScalar(PROPS[id].half)));
        }
        mesh.count = n;
        drawn(mesh);
      }
    },
  };
}
