import * as THREE from 'three';
import { getArchetype, type Headwear } from '../config/npcs';
import { isReachable, type Liftable } from '../entities/liftable';
import { at, instanced, merged, painted, toonMaterial } from './geometry';
import { interpolate } from './interpolate';

const SKIN = 0xf2c09a;
const HAIR = 0x5a3825;
const JEANS = 0x3d5a94;
const SHOE = 0x2b2233;
const WHITE = 0xffffff; // tinted per person with the shirt color

const UP = new THREE.Vector3(0, 1, 0);

interface Limb {
  mesh: THREE.InstancedMesh;
  pivot: THREE.Vector3;
  /** Swing angle for this limb, given the animation phase. */
  swing: (phase: number, pose: Pose) => number;
}
type Pose = 'idle' | 'dance' | 'wave' | 'aim' | 'walk' | 'run' | 'panic' | 'dazed';

/** Draws every person with a handful of instanced meshes, one per body part. */
export function createPeopleView(scene: THREE.Object3D, capacity: number) {
  const material = toonMaterial();
  const box = (w: number, h: number, d: number): THREE.BufferGeometry => new THREE.BoxGeometry(w, h, d);

  const head = instanced(
    merged([
      painted(new THREE.IcosahedronGeometry(0.33, 1), SKIN, at(0, 0.62, 0)),
      painted(new THREE.SphereGeometry(0.36, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2), HAIR, at(0, 0.66, -0.04, -0.25)),
      painted(box(0.06, 0.1, 0.04), SHOE, at(0.12, 0.62, 0.31)),
      painted(box(0.06, 0.1, 0.04), SHOE, at(-0.12, 0.62, 0.31)),
    ]),
    material,
    capacity,
  );
  const torso = instanced(painted(new THREE.CylinderGeometry(0.22, 0.33, 0.72, 8), WHITE, at(0, 0.02, 0)), material, capacity);

  // Limb geometry hangs down from its pivot.
  const armGeo = (): THREE.BufferGeometry => painted(box(0.15, 0.52, 0.16), WHITE, at(0, -0.22, 0));
  const legGeo = (): THREE.BufferGeometry =>
    merged([painted(box(0.2, 0.46, 0.22), JEANS, at(0, -0.23, 0)), painted(box(0.22, 0.12, 0.32), SHOE, at(0, -0.5, 0.05))]);
  const armSwing =
    (side: number) =>
    (phase: number, pose: Pose): number =>
      pose === 'dance' ? -1.9 + Math.sin(phase * 0.5) * 0.9 * side :
      pose === 'wave' ? (side > 0 ? Math.PI + Math.sin(phase) * 0.45 : 0) :
      pose === 'aim' ? -2.1 : pose === 'panic' ? Math.PI + Math.sin(phase * 2.2 + side) * 0.8 : pose === 'run' ? Math.PI + Math.sin(phase * 1.6) * 0.5 * side : pose === 'walk' ? Math.sin(phase) * 0.7 * side : 0;
  const legSwing =
    (side: number) =>
    (phase: number, pose: Pose): number =>
      pose === 'dance' ? Math.sin(phase * 0.5) * 0.35 * side : pose === 'panic' ? Math.sin(phase * 1.8) * 0.9 * side : pose === 'run' ? -Math.sin(phase * 1.6) * 1.1 * side : pose === 'walk' ? -Math.sin(phase) * 0.7 * side : 0;
  const limbs: Limb[] = [
    { mesh: instanced(armGeo(), material, capacity), pivot: new THREE.Vector3(0.36, 0.28, 0), swing: armSwing(1) },
    { mesh: instanced(armGeo(), material, capacity), pivot: new THREE.Vector3(-0.36, 0.28, 0), swing: armSwing(-1) },
    { mesh: instanced(legGeo(), material, capacity), pivot: new THREE.Vector3(0.14, -0.34, 0), swing: legSwing(1) },
    { mesh: instanced(legGeo(), material, capacity), pivot: new THREE.Vector3(-0.14, -0.34, 0), swing: legSwing(-1) },
  ];
  const hat = (parts: THREE.BufferGeometry[]): THREE.InstancedMesh => instanced(merged(parts), material, capacity);
  const headwear: Record<Headwear, THREE.InstancedMesh> = {
    policeCap: hat([
      painted(new THREE.CylinderGeometry(0.46, 0.38, 0.2, 10), 0x1f2f6e, at(0, 0.98, 0)),
      painted(new THREE.CylinderGeometry(0.39, 0.39, 0.1, 10), 0x11183a, at(0, 0.85, 0)),
      painted(box(0.5, 0.05, 0.28), 0x11183a, at(0, 0.82, 0.38)),
      painted(box(0.13, 0.13, 0.04), 0xffd75e, at(0, 0.98, 0.43)),
    ]),
    truckerCap: hat([
      painted(new THREE.SphereGeometry(0.4, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2), 0xf6ead2, at(0, 0.74, -0.02)),
      painted(box(0.5, 0.26, 0.12), 0x2f9e6e, at(0, 0.92, 0.28, -0.35)),
      painted(box(0.52, 0.06, 0.36), 0x2f9e6e, at(0, 0.78, 0.46)),
      painted(box(0.44, 0.2, 0.12), HAIR, at(0, 0.42, 0.28)), // beard
    ]),
    huntingCap: hat([
      painted(new THREE.SphereGeometry(0.41, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2), 0xff7a1f, at(0, 0.73, -0.02)),
      painted(box(0.52, 0.06, 0.36), 0xff7a1f, at(0, 0.78, 0.46)),
      painted(box(0.12, 0.4, 0.3), 0x7a3f2a, at(0.38, 0.6, 0)), // ear flaps
      painted(box(0.12, 0.4, 0.3), 0x7a3f2a, at(-0.38, 0.6, 0)),
      painted(box(0.44, 0.2, 0.12), HAIR, at(0, 0.42, 0.28)), // beard
    ]),
    longHair: hat([
      painted(new THREE.SphereGeometry(0.4, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2), 0xb5733a, at(0, 0.67, -0.04, -0.2)),
      painted(box(0.66, 0.75, 0.16), 0xb5733a, at(0, 0.38, -0.3)),
      painted(new THREE.CylinderGeometry(0.41, 0.41, 0.09, 10), 0xffe14d, at(0, 0.76, 0)), // headband
    ]),
  };
  const worn = Object.values(headwear);
  const all = [head, torso, ...limbs.map((l) => l.mesh)];
  scene.add(...worn, ...all);

  const pos = new THREE.Vector3();
  const rot = new THREE.Quaternion();
  const scale = new THREE.Vector3();
  const sway = new THREE.Quaternion();
  const body = new THREE.Matrix4();
  const limbMatrix = new THREE.Matrix4();
  const color = new THREE.Color();

  return {
    update(items: readonly Liftable[], alpha: number, time: number): void {
      let n = 0;
      for (const m of worn) m.count = 0;
      for (const p of items) {
        if (p.kind !== 'person' || !isReachable(p) || n >= capacity) continue;
        const look = getArchetype(p.npc.archetype).look;
        interpolate(p, alpha, pos, rot);
        const moving = p.npc.wish.x !== 0 || p.npc.wish.z !== 0;
        const pose: Pose =
          p.npc.mode === 'walking' ? (moving ? (p.npc.level === 'aware' && !p.npc.orders ? 'run' : 'walk') : p.npc.orders?.aiming ? 'aim' : (p.npc.gesture ?? 'idle')) : p.npc.mode === 'dazed' ? 'dazed' : 'panic';
        const phase = time * 9 + p.id * 1.7;
        if (pose === 'walk') pos.y += Math.abs(Math.sin(phase)) * 0.1;
        if (pose === 'dance') {
          pos.y += Math.abs(Math.sin(phase * 0.5)) * 0.12;
          rot.multiply(sway.setFromAxisAngle(UP, Math.sin(phase * 0.25) * 0.8));
        }
        body.compose(pos, rot, scale.setScalar(look.scale));
        head.setMatrixAt(n, body);
        torso.setMatrixAt(n, body);
        if (look.headwear) {
          const mesh = headwear[look.headwear];
          mesh.setMatrixAt(mesh.count++, body);
        }
        color.set(look.shirts[p.shirt] ?? WHITE);
        torso.setColorAt(n, color);
        limbs.forEach((limb, i) => {
          limbMatrix.makeRotationX(limb.swing(phase, pose)).setPosition(limb.pivot).premultiply(body);
          limb.mesh.setMatrixAt(n, limbMatrix);
          if (i < 2) limb.mesh.setColorAt(n, color); // sleeves match the shirt
        });
        n++;
      }
      for (const m of worn) m.instanceMatrix.needsUpdate = true;
      for (const m of all) {
        m.count = n;
        m.instanceMatrix.needsUpdate = true;
        if (m.instanceColor) m.instanceColor.needsUpdate = true;
      }
    },
  };
}
