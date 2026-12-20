import * as THREE from 'three';
import { at, merged, painted } from '../geometry';
import { GLASS, LIT, NEON, SATIN } from '../modelMaterial';
import { ball, bar, loft, roundBox } from './shapes';

/** Where the puffs of a cloud are, and how big: a flat bottom with a heap on top. */
const PUFFS: readonly (readonly [x: number, y: number, z: number, r: number])[] = [
  [0, 0.2, 0, 2.3], [2.1, -0.1, 0.4, 1.75], [-2.2, -0.15, -0.3, 1.8], [0.5, -0.2, 2, 1.6], [-0.6, -0.1, -2, 1.65],
  [3.5, -0.45, 0.2, 1.1], [-3.6, -0.5, 0.2, 1.15], [1.8, -0.4, 1.9, 1.15], [-1.9, -0.35, 1.6, 1.3], [1.6, -0.3, -1.8, 1.3], [-1.9, -0.45, -2, 1.05],
  [0.8, 1.5, -0.3, 1.5], [-1, 1.3, 0.3, 1.4], [0, 2.2, 0, 1.05],
];

/** How softly the puffs flow into each other (lower is softer), and where the flat bottom is. */
const BLEND = 4.5;
const BOTTOM = -1.35;

/** Roughly how far a point is outside the cloud. Negative inside it. */
function outside(x: number, y: number, z: number): number {
  let sum = 0;
  for (const [px, py, pz, r] of PUFFS) sum += Math.exp(-BLEND * (Math.hypot(x - px, y - py, z - pz) - r));
  // Small curls on top of the big puffs.
  const curls = 0.07 * Math.sin(x * 3.1 + 1) * Math.sin(y * 3.4) * Math.sin(z * 2.9 + 2);
  const puffs = -Math.log(sum) / BLEND + curls;
  return Math.log(Math.exp(BLEND * puffs) + Math.exp(BLEND * (BOTTOM - y))) / BLEND;
}

/** One smooth skin around all the puffs, found by walking inward from every direction. */
export function cloud(): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(1, 96, 64);
  const p = g.getAttribute('position');
  const n = g.getAttribute('normal');
  const v = new THREE.Vector3();
  const e = 0.02;
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    let t = 7;
    for (let k = 0; k < 40; k++) t -= outside(v.x * t, v.y * t, v.z * t) * 0.85;
    v.multiplyScalar(t);
    p.setXYZ(i, v.x, v.y, v.z);
    const { x, y, z } = v;
    v.set(outside(x + e, y, z) - outside(x - e, y, z), outside(x, y + e, z) - outside(x, y - e, z), outside(x, y, z + e) - outside(x, y, z - e)).normalize();
    n.setXYZ(i, v.x, v.y, v.z);
  }
  return g;
}

const CREAM = 0xf3ead6;
const RED = 0xd8483f;
const DARK = 0x3a3550;

/** An airship, nose toward +z, about as wide as the saucer it hides. */
export function blimp(): THREE.BufferGeometry {
  const fin = (turn: number): THREE.BufferGeometry =>
    painted(roundBox(0.14, 1.7, 1.5, 0.06, 2), (_x, y) => (y > 0.25 ? RED : CREAM), at(0, 0, -4.2, 0, 0, turn).multiply(at(0, 1.75, 0)), SATIN);
  return merged([
    painted(
      loft([
        { at: -5.6, w: 0.05, d: 0.05 }, { at: -5.2, w: 0.65, d: 0.65 }, { at: -4, w: 1.3, d: 1.3 }, { at: -2, w: 2, d: 2 },
        { at: 0.5, w: 2.3, d: 2.3 }, { at: 2.8, w: 2.05, d: 2.05 }, { at: 4.4, w: 1.3, d: 1.3 }, { at: 5.1, w: 0.6, d: 0.6 }, { at: 5.35, w: 0.05, d: 0.05 },
      ], { sides: 28, along: 'z', smooth: 5, crease: 1.4 }),
      (_x, _y, z) => (z > 4.2 || z < -4.6 || Math.abs(z - 0.4) < 0.75 ? RED : CREAM),
      undefined,
      SATIN,
    ),
    ...[0, 1, 2, 3].map((i) => fin(Math.PI / 4 + (i * Math.PI) / 2)),
    // The cabin, with light in the windows.
    painted(roundBox(1.2, 0.85, 2.9, 0.3, 3), DARK, at(0, -2.55, 0.6), SATIN),
    painted(roundBox(1.24, 0.3, 2.1, 0.1, 2), 0xffdf8f, at(0, -2.48, 0.5), LIT),
    painted(roundBox(0.8, 0.3, 0.2, 0.08, 2), 0x9fd0ff, at(0, -2.45, 2), GLASS),
    ...[-1, 1].flatMap((s) => [
      bar([s * 0.5, -2.6, -0.4], [s * 1.15, -2.5, -0.6], 0.06, DARK),
      painted(new THREE.CapsuleGeometry(0.22, 0.5, 4, 12), RED, at(s * 1.2, -2.5, -0.6, Math.PI / 2), SATIN),
    ]),
    painted(ball(0.12, 8), 0xff4030, at(0, -2.2, -3), NEON),
  ]);
}

/** The propellers, just behind the engines. */
export const PROPELLERS = [{ x: -1.2, y: -2.5, z: -1.15 }, { x: 1.2, y: -2.5, z: -1.15 }] as const;
export const propeller = (): THREE.BufferGeometry =>
  merged([0, Math.PI / 2].map((a) => painted(roundBox(0.09, 1.1, 0.04, 0.015), 0x2a2638, at(0, 0, 0, 0, 0, a))));
