import * as THREE from 'three';
import type { Gear, HairStyle, Headwear } from '../../config/npcs';
import { at, merged, painted } from '../geometry';
import { CHROME, GLASS, NEON, PAINT, SATIN } from '../modelMaterial';
import { ball, bar, hose, loft, roundBox } from './shapes';

type Geo = THREE.BufferGeometry;

const WHITE = 0xffffff; // tinted per person
const INK = 0x1d1620;
const SHOE = 0x4a3c40;

/** Where the limbs are attached. The origin is the middle of the body, with the feet 0.9 below it. */
export const JOINTS = { shoulder: { x: 0.27, y: 0.25 }, elbow: -0.24, hip: { x: 0.115, y: -0.32 }, knee: -0.27, neck: 0.36 } as const;

const dome = (r: number, reach = 0.5): Geo => new THREE.SphereGeometry(r, 14, 7, 0, Math.PI * 2, 0, Math.PI * reach);

/** Everything on the head hangs from the neck, so that it turns along. */
const onHead = (parts: Geo[]): Geo => merged(parts).translate(0, -JOINTS.neck, 0);

/** Body parts, each drawn once for everybody. The skin, shirt, pants and hair get their color per person. */
export const BODY = {
  head: () =>
    onHead([
      painted(ball(0.32, 14), WHITE, at(0, 0.62, 0, 0, 0, 0, 0.95, 1.04, 0.97)),
      painted(new THREE.CylinderGeometry(0.09, 0.11, 0.2, 8), WHITE, at(0, 0.32, 0)),
      painted(ball(0.065, 6), WHITE, at(0.305, 0.6, 0)),
      painted(ball(0.065, 6), WHITE, at(-0.305, 0.6, 0)),
      painted(ball(0.06, 6), 0xffe0d4, at(0, 0.57, 0.32)),
      painted(ball(0.055, 8), INK, at(0.12, 0.65, 0.275, 0, 0, 0, 0.85, 1.35, 0.6), CHROME),
      painted(ball(0.055, 8), INK, at(-0.12, 0.65, 0.275, 0, 0, 0, 0.85, 1.35, 0.6), CHROME),
      hose([[-0.1, 0.49, 0.27], [0, 0.45, 0.285], [0.1, 0.49, 0.27]], 0.016, 0x7a3030, undefined, 4),
    ]),
  /** One of the hive's own: a big skull that narrows to the chin, and eyes that take up half the face. */
  hiveHead: () =>
    onHead([
      painted(loft([{ at: 0.32, w: 0.05, d: 0.06, o: 0.08 }, { at: 0.4, w: 0.13, d: 0.13, o: 0.07 }, { at: 0.56, w: 0.26, d: 0.25, o: 0.03 }, { at: 0.76, w: 0.37, d: 0.36, o: -0.02 }, { at: 0.92, w: 0.36, d: 0.36, o: -0.05 }, { at: 1.05, w: 0.24, d: 0.25, o: -0.06 }, { at: 1.11, w: 0.06, d: 0.07, o: -0.06 }], { sides: 18, smooth: 2 }), WHITE),
      painted(new THREE.CylinderGeometry(0.055, 0.075, 0.26, 8), WHITE, at(0, 0.3, 0)),
      ...[-1, 1].map((s) => painted(ball(0.12, 12), INK, at(s * 0.155, 0.66, 0.225, 0.25, s * 0.45, s * -0.5, 0.85, 1.45, 0.55), CHROME)),
      hose([[-0.05, 0.43, 0.2], [0, 0.42, 0.21], [0.05, 0.43, 0.2]], 0.01, 0x2f5a35, undefined, 4),
      // Two feelers with glowing tips.
      ...[-1, 1].flatMap((s) => [bar([s * 0.12, 1.02, -0.02], [s * 0.24, 1.34, 0.02], 0.018, WHITE), painted(ball(0.055, 8), 0xffe46b, at(s * 0.245, 1.36, 0.02), NEON)]),
    ]),
  torso: () =>
    painted(
      loft([
        { at: -0.36, w: 0.2, d: 0.15 },
        { at: -0.2, w: 0.23, d: 0.175 },
        { at: 0, w: 0.225, d: 0.17 },
        { at: 0.18, w: 0.26, d: 0.165 },
        { at: 0.29, w: 0.22, d: 0.14 },
        { at: 0.36, w: 0.1, d: 0.09 },
      ], { sides: 12, square: 2.5, smooth: 1, crease: 1.2 }),
      WHITE,
    ),
  pelvis: () =>
    painted(loft([{ at: -0.47, w: 0.15, d: 0.11 }, { at: -0.38, w: 0.225, d: 0.165 }, { at: -0.25, w: 0.225, d: 0.17 }], { sides: 12, square: 2.5 }), WHITE),
  upperArm: () =>
    painted(loft([{ at: -0.27, w: 0.085, d: 0.085 }, { at: -0.06, w: 0.09, d: 0.095 }, { at: 0.06, w: 0.055, d: 0.065 }], { sides: 8, smooth: 1, crease: 1.2 }), WHITE),
  forearm: () =>
    merged([
      painted(loft([{ at: -0.24, w: 0.045, d: 0.045 }, { at: -0.05, w: 0.065, d: 0.065 }, { at: 0.04, w: 0.05, d: 0.05 }], { sides: 8, crease: 1.2 }), WHITE),
      painted(ball(0.08, 8), WHITE, at(0, -0.27, 0, 0, 0, 0, 0.8, 1.1, 1)),
    ]),
  thigh: () =>
    painted(loft([{ at: -0.3, w: 0.09, d: 0.095 }, { at: -0.05, w: 0.115, d: 0.125 }, { at: 0.07, w: 0.08, d: 0.09 }], { sides: 8, smooth: 1, crease: 1.2 }), WHITE),
  shin: () =>
    merged([
      painted(loft([{ at: -0.25, w: 0.085, d: 0.09 }, { at: 0.03, w: 0.09, d: 0.095 }], { sides: 8, crease: 1.2 }), WHITE),
      painted(
        loft([{ at: -0.11, w: 0.07, d: 0.055 }, { at: -0.06, w: 0.085, d: 0.075 }, { at: 0.08, w: 0.095, d: 0.065 }, { at: 0.2, w: 0.07, d: 0.045 }], { sides: 8, along: 'z', smooth: 1, crease: 1.2 }),
        SHOE,
        at(0, -0.245, 0),
      ),
    ]),
} as const;

export const HAIR: Record<HairStyle, () => Geo> = {
  short: () => onHead([painted(dome(0.345, 0.52), WHITE, at(0, 0.655, -0.035, -0.38, 0, 0, 1, 1.02, 1))]),
  ponytail: () =>
    onHead([
      painted(dome(0.345, 0.52), WHITE, at(0, 0.655, -0.035, -0.38)),
      painted(ball(0.1, 8), WHITE, at(0, 0.74, -0.36)),
      painted(loft([{ at: -0.36, w: 0.02, d: 0.02, o: -0.06 }, { at: -0.18, w: 0.1, d: 0.08, o: -0.04 }, { at: 0, w: 0.06, d: 0.06 }], { sides: 8, smooth: 1, crease: 1.2 }), WHITE, at(0, 0.74, -0.4)),
    ]),
  long: () =>
    onHead([
      painted(dome(0.35, 0.52), WHITE, at(0, 0.65, -0.03, -0.32)),
      painted(
        loft([{ at: 0.08, w: 0.22, d: 0.07 }, { at: 0.25, w: 0.33, d: 0.13 }, { at: 0.55, w: 0.345, d: 0.2, o: 0.04 }, { at: 0.75, w: 0.28, d: 0.15, o: 0.04 }], { sides: 12, smooth: 1, crease: 1.2 }),
        WHITE,
        at(0, 0, -0.2),
      ),
    ]),
  beard: () =>
    onHead([
      painted(ball(0.24, 10), WHITE, at(0, 0.45, 0.13, 0, 0, 0, 1.08, 0.75, 0.85)),
      painted(ball(0.07, 8), WHITE, at(0, 0.52, 0.31, 0, 0, 0, 2, 0.55, 0.7)),
    ]),
};

const cap = (crown: number, front: number): Geo[] => [
  painted(dome(0.375), (_x, _y, z) => (z > 0.1 ? front : crown), at(0, 0.715, -0.02, -0.08, 0, 0, 1, 0.95, 1)),
  painted(ball(0.2, 10), front, at(0, 0.75, 0.4, 0.12, 0, 0, 1.35, 0.13, 1.1)),
  painted(ball(0.035, 6), front, at(0, 1.07, -0.02)),
];

export const HEADWEAR: Record<Headwear, () => Geo> = {
  policeCap: () =>
    onHead([
      painted(loft([{ at: 0, w: 0.355, d: 0.36 }, { at: 0.09, w: 0.36, d: 0.365 }, { at: 0.12, w: 0.36, d: 0.365 }, { at: 0.22, w: 0.46, d: 0.47 }, { at: 0.28, w: 0.4, d: 0.42 }, { at: 0.3, w: 0.2, d: 0.2 }], { sides: 16 }),
        (_x, y) => (y < 0.1 ? 0x10162f : 0x24367c), at(0, 0.8, -0.01, 0.05)),
      painted(ball(0.2, 10), 0x10162f, at(0, 0.8, 0.36, 0.3, 0, 0, 1.4, 0.13, 1), CHROME),
      painted(new THREE.CylinderGeometry(0.075, 0.075, 0.04, 8), 0xffd75e, at(0, 0.99, 0.42, 1.25), CHROME),
    ]),
  truckerCap: () => onHead(cap(0xf6ead2, 0x2f9e6e)),
  hardHat: () =>
    onHead([
      painted(loft([{ at: 0, w: 0.43, d: 0.47 }, { at: 0.03, w: 0.43, d: 0.47 }, { at: 0.05, w: 0.36, d: 0.37 }, { at: 0.2, w: 0.34, d: 0.35 }, { at: 0.3, w: 0.24, d: 0.25 }, { at: 0.34, w: 0.08, d: 0.08 }], { sides: 16 }), 0xffc22e, at(0, 0.76, 0.02, 0.04), PAINT),
      painted(roundBox(0.06, 0.06, 0.4, 0.02), 0xffc22e, at(0, 1.08, 0.02), PAINT),
    ]),
  beanie: () =>
    onHead([
      painted(loft([{ at: 0, w: 0.36, d: 0.37 }, { at: 0.1, w: 0.365, d: 0.375 }, { at: 0.12, w: 0.35, d: 0.36 }, { at: 0.25, w: 0.3, d: 0.31 }, { at: 0.34, w: 0.12, d: 0.12 }], { sides: 16 }), (_x, y) => (y < 0.12 ? 0x2f6a5a : 0x3f8f78), at(0, 0.76, -0.02, -0.08)),
      painted(ball(0.08, 8), 0xf6ead2, at(0, 1.1, -0.06)),
    ]),
  huntingCap: () =>
    onHead([
      ...cap(0xff7a1f, 0xff7a1f),
      ...[-1, 1].map((s) => painted(ball(0.16, 8), 0x8a4a30, at(s * 0.33, 0.6, -0.03, 0, 0, 0, 0.4, 1.35, 1))),
    ]),
  headband: () => onHead([painted(new THREE.TorusGeometry(0.335, 0.03, 6, 20), 0xffe14d, at(0, 0.78, -0.01, Math.PI / 2 - 0.1, 0, 0, 1, 1, 1.6)), ...[0.3, -0.3].map((a) => bar([0, 0.78, -0.34], [a * 0.4, 0.55, -0.42], 0.025, 0xffe14d))]),
  shades: () =>
    onHead([
      ...[-1, 1].map((s) => painted(roundBox(0.2, 0.12, 0.06, 0.03, 2), 0x0c0d14, at(s * 0.125, 0.645, 0.325, 0, s * 0.3), GLASS)),
      ...[-1, 1].map((s) => bar([s * 0.22, 0.66, 0.29], [s * 0.335, 0.66, 0], 0.015, 0x0c0d14)),
      bar([-0.04, 0.665, 0.35], [0.04, 0.665, 0.35], 0.015, 0x0c0d14),
    ]),
  sunHat: () =>
    onHead([
      painted(
        loft([{ at: 0, w: 0.56, d: 0.58 }, { at: 0.03, w: 0.55, d: 0.57 }, { at: 0.06, w: 0.36, d: 0.37 }, { at: 0.14, w: 0.345, d: 0.355 }, { at: 0.28, w: 0.28, d: 0.29 }, { at: 0.33, w: 0.12, d: 0.13 }], { sides: 18 }),
        (_x, y) => (y > 0.05 && y < 0.15 ? 0x7a4a30 : 0xdcc08a),
        at(0, 0.76, -0.01, -0.06),
      ),
    ]),
  cowboyHat: () =>
    onHead([
      // A wide brim that curls up at the sides, and a tall crown with a dent in the top.
      painted(
        loft([{ at: 0, w: 0.62, d: 0.66 }, { at: 0.025, w: 0.6, d: 0.64 }, { at: 0.06, w: 0.33, d: 0.37 }, { at: 0.18, w: 0.32, d: 0.36 }, { at: 0.36, w: 0.3, d: 0.33 }, { at: 0.4, w: 0.18, d: 0.26 }], { sides: 20 }),
        (x, y) => (y > 0.06 && y < 0.12 ? 0x2a1a14 : y < 0.04 && Math.abs(x) > 0.4 ? 0x7a4a2e : 0x8a5a36),
        at(0, 0.76, -0.01, -0.05),
        SATIN,
      ),
      ...[-1, 1].map((s) => painted(ball(0.2, 10), 0x8a5a36, at(s * 0.52, 0.84, -0.01, 0, 0, s * -0.7, 0.5, 0.12, 1.2), SATIN)),
    ]),
};

/** Belongs on the body, except for what's held, which hangs from the right hand. */
export const GEAR: Record<Gear, { held: boolean; make: () => Geo }> = {
  backpack: {
    held: false,
    make: () =>
      merged([
        painted(roundBox(0.4, 0.5, 0.22, 0.09, 2), 0x3f7a6a, at(0, 0.05, -0.28)),
        painted(roundBox(0.3, 0.2, 0.1, 0.05), 0x2f5c50, at(0, -0.05, -0.41)),
        painted(new THREE.CylinderGeometry(0.09, 0.09, 0.46, 10), 0xe0a040, at(0, 0.38, -0.27, 0, 0, Math.PI / 2)),
        ...[-1, 1].map((s) => hose([[s * 0.14, 0.28, -0.18], [s * 0.15, 0.35, 0], [s * 0.15, 0.2, 0.185], [s * 0.17, -0.05, 0.18], [s * 0.2, -0.12, -0.15]], 0.026, 0x2f5c50, undefined, 8)),
      ]),
  },
  dutyBelt: {
    held: false,
    make: () =>
      merged([
        painted(loft([{ at: -0.31, w: 0.245, d: 0.19 }, { at: -0.23, w: 0.245, d: 0.19 }], { sides: 12, square: 2.5 }), 0x15131c, undefined, SATIN),
        painted(roundBox(0.09, 0.08, 0.03, 0.01), 0xffd75e, at(0, -0.27, 0.195), CHROME),
        painted(roundBox(0.08, 0.18, 0.12, 0.03), 0x15131c, at(0.26, -0.34, 0)),
        painted(new THREE.CylinderGeometry(0.045, 0.045, 0.03, 8), 0xffd75e, at(0.12, 0.14, 0.175, 1.45), CHROME),
        painted(loft([{ at: 0, w: 0.035, d: 0.02 }, { at: 0.18, w: 0.025, d: 0.02 }]), 0x10162f, at(0, 0.1, 0.17, -0.05)),
      ]),
  },
  suit: {
    held: false,
    make: () =>
      merged([
        // White shirt, black tie and lapels, and a badge on the belt.
        painted(loft([{ at: 0, w: 0.02, d: 0.02 }, { at: 0.16, w: 0.07, d: 0.025 }, { at: 0.31, w: 0.1, d: 0.03 }], { sides: 10 }), 0xf6f6fa, at(0, 0, 0.165, -0.06)),
        painted(loft([{ at: -0.02, w: 0.012, d: 0.02 }, { at: 0.04, w: 0.035, d: 0.022 }, { at: 0.26, w: 0.018, d: 0.02 }, { at: 0.3, w: 0.03, d: 0.025 }]), 0x14151f, at(0, 0, 0.185, -0.06), SATIN),
        ...[-1, 1].map((s) => bar([s * 0.025, -0.02, 0.19], [s * 0.115, 0.3, 0.15], 0.022, 0x1c1f2b)),
        painted(roundBox(0.07, 0.09, 0.025, 0.01), 0xffd75e, at(0.15, -0.24, 0.175), CHROME),
      ]),
  },
  vest: {
    held: false,
    make: () =>
      painted(
        loft([{ at: -0.3, w: 0.245, d: 0.19 }, { at: 0, w: 0.25, d: 0.19 }, { at: 0.18, w: 0.275, d: 0.185 }, { at: 0.31, w: 0.2, d: 0.14 }], { sides: 12, square: 2.5 }),
        (_x, y, z) => (y > -0.12 && y < -0.02 && z < 0.1 ? 0xffe9a0 : 0xff7a1f),
      ),
  },
  pistol: {
    held: true,
    make: () => merged([painted(roundBox(0.05, 0.2, 0.06, 0.02), 0x20202c, at(0, -0.36, 0.07), SATIN), painted(roundBox(0.045, 0.07, 0.12, 0.02), 0x20202c, at(0, -0.28, 0.06), SATIN)]),
  },
  rifle: {
    held: true,
    make: () =>
      merged([
        bar([0, -0.3, 0.06], [0, -0.95, 0.08], 0.022, 0x2a2a36, CHROME),
        painted(roundBox(0.06, 0.4, 0.07, 0.02), 0x8a5530, at(0, -0.42, 0.05), SATIN),
        painted(roundBox(0.06, 0.3, 0.12, 0.03), 0x8a5530, at(0, -0.08, 0.02, 0.15), SATIN),
      ]),
  },
  shotgun: {
    held: true,
    make: () =>
      merged([
        ...[-0.022, 0.022].map((x) => bar([x, -0.3, 0.07], [x, -0.88, 0.085], 0.026, 0x3a3a46, CHROME)),
        painted(roundBox(0.085, 0.24, 0.08, 0.025), 0x9a6238, at(0, -0.5, 0.05), SATIN),
        painted(roundBox(0.065, 0.32, 0.13, 0.03), 0x9a6238, at(0, -0.1, 0.02, 0.18), SATIN),
      ]),
  },
  briefcase: {
    held: true,
    make: () =>
      merged([
        painted(roundBox(0.09, 0.3, 0.4, 0.03), 0x5a3826, at(0, -0.5, 0.02), SATIN),
        painted(roundBox(0.1, 0.02, 0.4, 0.01), 0xd8b04a, at(0, -0.45, 0.02), CHROME),
        bar([0, -0.34, -0.06], [0, -0.3, 0.02], 0.015, 0x2a1a12),
        bar([0, -0.3, 0.02], [0, -0.34, 0.1], 0.015, 0x2a1a12),
      ]),
  },
  camera: {
    held: true,
    make: () =>
      merged([
        painted(roundBox(0.15, 0.2, 0.28, 0.04, 2), 0x2b2c38, at(0, -0.36, 0.02), SATIN),
        bar([0, -0.44, 0.02], [0, -0.56, 0.02], 0.055, 0x15161e, SATIN, 0.065, 12),
        painted(ball(0.05, 8), 0x8fc4ff, at(0, -0.55, 0.02), GLASS),
        painted(ball(0.026, 6), 0xff4030, at(0.05, -0.45, 0.13), NEON),
      ]),
  },
  megaphone: {
    held: true,
    make: () =>
      merged([
        painted(roundBox(0.05, 0.12, 0.06, 0.02), 0x2a2a36, at(0, -0.28, 0.06), SATIN),
        painted(loft([{ at: 0, w: 0.1, d: 0.1 }, { at: 0.12, w: 0.13, d: 0.13 }, { at: 0.36, w: 0.3, d: 0.3 }, { at: 0.37, w: 0.28, d: 0.28 }], { sides: 14 }), (_x, y) => (y > 0.3 ? 0xd8231f : 0xf4efe6), at(0, -0.26, 0.02, Math.PI), PAINT),
      ]),
  },
  raygun: {
    held: true,
    make: () =>
      merged([
        painted(roundBox(0.06, 0.12, 0.2, 0.025), 0x4b4370, at(0, -0.27, 0.07), SATIN),
        painted(loft([{ at: -0.72, w: 0.035, d: 0.035 }, { at: -0.6, w: 0.05, d: 0.05 }, { at: -0.5, w: 0.09, d: 0.09 }, { at: -0.34, w: 0.1, d: 0.1 }, { at: -0.24, w: 0.05, d: 0.05 }], { sides: 12, smooth: 1 }), 0xc9d2f0, at(0, 0, 0.05), CHROME),
        ...[-0.58, -0.64].map((y) => painted(new THREE.TorusGeometry(0.075, 0.014, 6, 14), 0xff5fd0, at(0, y, 0.05, Math.PI / 2), NEON)),
        painted(ball(0.05, 8), 0xff5fd0, at(0, -0.74, 0.05), NEON),
      ]),
  },
  breastplate: {
    held: false,
    make: () =>
      merged([
        painted(loft([{ at: -0.18, w: 0.24, d: 0.185 }, { at: 0.02, w: 0.255, d: 0.2 }, { at: 0.2, w: 0.285, d: 0.2 }, { at: 0.31, w: 0.2, d: 0.15 }], { sides: 14, square: 2.6 }), 0x5a639a, undefined, CHROME),
        ...[-1, 1].map((s) => painted(ball(0.14, 10), 0x5a639a, at(s * 0.3, 0.29, 0, 0, 0, 0, 1.15, 0.8, 1.1), CHROME)),
        painted(ball(0.06, 10), 0xff5fd0, at(0, 0.1, 0.2, 0, 0, 0, 1, 1, 0.5), NEON),
      ]),
  },
  flashlight: {
    held: true,
    make: () =>
      merged([
        bar([0, -0.24, 0.02], [0, -0.44, 0.02], 0.04, 0xffc83d, SATIN),
        bar([0, -0.44, 0.02], [0, -0.52, 0.02], 0.045, 0x2a2a36, SATIN, 0.075),
        painted(new THREE.CylinderGeometry(0.068, 0.068, 0.02, 12), 0xfff3c8, at(0, -0.525, 0.02), NEON),
      ]),
  },
};
