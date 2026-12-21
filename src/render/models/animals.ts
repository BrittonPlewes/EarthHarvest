import * as THREE from 'three';
import type { SpeciesId } from '../../config/npcs/animals';
import { at, merged, painted } from '../geometry';
import { CHROME, SATIN } from '../modelMaterial';
import { noise } from '../noise';
import { ball, bar, hose, loft, roundBox, type Point } from './shapes';

type Geo = THREE.BufferGeometry;
const BOTH = [-1, 1] as const;

const WHITE = 0xffffff; // tinted per animal
const INK = 0x1d1620;
const HORN = 0xe8dcc0;
const HOOF = 0x4a3c40;
const PINK = 0xf2a6a0;

/** The origin of the body is its middle. Heads, legs and wings hang from their joints. */
export interface AnimalModel {
  body: () => Geo;
  head: () => Geo;
  leg: () => Geo;
  neck: Point;
  /** Where the legs are attached. */
  hips: readonly Point[];
  /** How far the neck bends to reach the grass, in radians. */
  graze: number;
  /** Where a rider sits, if it can carry one. */
  saddle?: Point;
}

const eyes = (x: number, y: number, z: number, r: number): Geo[] =>
  BOTH.map((s) => painted(ball(r, 8), INK, at(s * x, y, z, 0, 0, 0, 0.7, 1.25, 0.9), CHROME));
const four = (x: number, y: number, front: number, back: number): Point[] => [[x, y, front], [-x, y, front], [x, y, back], [-x, y, back]];
const leg = (length: number, r: number, foot: number, color = WHITE): Geo =>
  merged([
    painted(loft([{ at: -length * 0.85, w: r * 0.75, d: r * 0.75 }, { at: -length * 0.4, w: r * 0.8, d: r * 0.85 }, { at: 0, w: r * 1.3, d: r * 1.5 }, { at: r, w: r * 0.8, d: r }], { sides: 9, smooth: 1, crease: 1.2 }), color),
    painted(new THREE.CylinderGeometry(r * 0.82, r, length * 0.17, 9), foot, at(0, -length * 0.915, 0), SATIN),
  ]);

const cow: AnimalModel = {
  neck: [0, 0.38, 0.8],
  hips: four(0.27, -0.02, 0.58, -0.62),
  graze: 1.3,
  saddle: [0, 0.5, 0.15],
  body: () =>
    merged([
      painted(
        loft(
          [{ at: -0.95, w: 0.16, d: 0.2, o: 0.24 }, { at: -0.82, w: 0.37, d: 0.38, o: 0.14 }, { at: -0.35, w: 0.44, d: 0.42, o: 0.1 }, { at: 0.3, w: 0.43, d: 0.42, o: 0.1 }, { at: 0.75, w: 0.34, d: 0.38, o: 0.16 }, { at: 0.95, w: 0.15, d: 0.2, o: 0.26 }],
          { sides: 32, along: 'z', square: 2.5, smooth: 7, crease: 1.4 },
        ),
        (x, y, z) => (noise(x * 3.1 + 8, z * 2.9 + 3, 5) + noise(y * 3.2 + 4, z * 3.3 + 7, 9) > 1.06 ? 0x3a302e : WHITE),
      ),
      painted(ball(0.2, 12), PINK, at(0, -0.3, -0.42, 0, 0, 0, 1.05, 0.7, 1)),
      hose([[0, 0.42, -0.9], [0, 0.35, -1.06], [0, -0.05, -1.08]], 0.03, WHITE),
      painted(ball(0.08, 8), 0x3a302e, at(0, -0.14, -1.08, 0, 0, 0, 1, 1.6, 1)),
    ]),
  head: () =>
    merged([
      painted(loft([{ at: -0.18, w: 0.2, d: 0.24 }, { at: 0.12, w: 0.18, d: 0.2, o: 0.1 }, { at: 0.3, w: 0.16, d: 0.17, o: 0.16 }], { along: 'z', smooth: 1, crease: 1.4 }), WHITE),
      painted(loft([{ at: 0.1, w: 0.14, d: 0.16, o: 0.2 }, { at: 0.24, w: 0.23, d: 0.23, o: 0.19 }, { at: 0.45, w: 0.21, d: 0.2, o: 0.13 }, { at: 0.62, w: 0.16, d: 0.14, o: 0.06 }], { along: 'z', smooth: 2, crease: 1.4 }), (x) => (Math.abs(x) < 0.07 ? WHITE : 0x4a3c38)),
      painted(ball(0.19, 14), PINK, at(0, 0.04, 0.64, 0, 0, 0, 1.08, 0.82, 0.8)),
      ...BOTH.map((s) => painted(ball(0.03, 6), 0x8a4a4a, at(s * 0.08, 0.08, 0.785))),
      ...eyes(0.19, 0.24, 0.43, 0.05),
      ...BOTH.map((s) => painted(ball(0.13, 8), 0x4a3c38, at(s * 0.34, 0.26, 0.24, 0, 0, s * -0.25, 1.3, 0.5, 0.75))),
      ...BOTH.map((s) => hose([[s * 0.12, 0.38, 0.24], [s * 0.25, 0.45, 0.25], [s * 0.29, 0.58, 0.28]], 0.035, HORN, SATIN, 6)),
      painted(ball(0.07, 8), 0xffc83d, at(0, -0.24, 0.22), CHROME),
      painted(new THREE.TorusGeometry(0.235, 0.028, 5, 18), 0xb8433a, at(0, 0, 0.06, 0.12, 0, 0, 0.92, 1.12, 1)),
    ]),
  leg: () => leg(0.72, 0.105, HOOF),
};

/** Lumps of wool all over an egg shape. */
function fleece(w: number, h: number, l: number, lump: number, count: number): Geo {
  const parts = [painted(ball(1, 12), WHITE, at(0, 0, 0, 0, 0, 0, w, h, l))];
  for (let i = 0; i < count; i++) {
    // Evenly spread over a sphere.
    const y = 1 - ((i + 0.5) / count) * 2;
    const r = Math.sqrt(1 - y * y);
    const a = i * 2.39996;
    parts.push(painted(ball(lump, 7), WHITE, at(Math.cos(a) * r * w, y * h, Math.sin(a) * r * l)));
  }
  return merged(parts);
}

const sheep: AnimalModel = {
  neck: [0, 0.2, 0.44],
  hips: four(0.17, -0.12, 0.28, -0.28),
  graze: 1,
  body: () => merged([fleece(0.31, 0.27, 0.46, 0.13, 46).translate(0, 0.12, 0), painted(ball(0.1, 8), WHITE, at(0, 0.2, -0.57))]),
  head: () =>
    merged([
      painted(loft([{ at: -0.05, w: 0.1, d: 0.12 }, { at: 0.12, w: 0.135, d: 0.15, o: 0.06 }, { at: 0.36, w: 0.085, d: 0.09, o: 0 }], { along: 'z', smooth: 2, crease: 1.4 }), 0x4a4048),
      ...[[0, 0.2, 0.1], [0.08, 0.17, 0.05], [-0.08, 0.17, 0.05], [0, 0.17, 0]].map(([x, y, z]) => painted(ball(0.09, 7), WHITE, at(x!, y!, z!))),
      ...BOTH.map((s) => painted(ball(0.09, 8), 0x4a4048, at(s * 0.2, 0.08, 0.1, 0, 0, s * -0.35, 1.25, 0.5, 0.7))),
      ...BOTH.map((s) => painted(ball(0.038, 7), 0xf6f1e6, at(s * 0.105, 0.1, 0.22))),
      ...eyes(0.125, 0.1, 0.235, 0.022),
    ]),
  leg: () => leg(0.38, 0.055, INK, 0x4a4048),
};

const pig: AnimalModel = {
  neck: [0, 0.04, 0.42],
  hips: four(0.18, -0.12, 0.3, -0.32),
  graze: 0.5,
  body: () =>
    merged([
      painted(
        loft([{ at: -0.62, w: 0.12, d: 0.14, o: 0.06 }, { at: -0.5, w: 0.27, d: 0.27, o: 0.02 }, { at: -0.05, w: 0.33, d: 0.32 }, { at: 0.4, w: 0.27, d: 0.27, o: 0.03 }, { at: 0.55, w: 0.14, d: 0.15, o: 0.05 }], { sides: 18, along: 'z', smooth: 3, crease: 1.4 }),
        0xf0a8a4,
      ),
      hose([[0, 0.14, -0.6], [0.06, 0.2, -0.67], [0, 0.26, -0.7], [-0.06, 0.2, -0.73], [0.02, 0.16, -0.78]], 0.022, 0xe58f8c),
    ]),
  head: () =>
    merged([
      painted(ball(0.24, 14), 0xf0a8a4, at(0, 0.05, 0.12, 0, 0, 0, 1, 0.95, 1)),
      painted(new THREE.CylinderGeometry(0.1, 0.12, 0.16, 14), 0xe58f8c, at(0, 0, 0.38, Math.PI / 2), SATIN),
      ...BOTH.map((s) => painted(ball(0.025, 6), 0x9a4a4a, at(s * 0.04, 0, 0.46))),
      ...eyes(0.11, 0.12, 0.31, 0.032),
      ...BOTH.map((s) => painted(new THREE.ConeGeometry(0.1, 0.2, 8), 0xe58f8c, at(s * 0.15, 0.27, 0.12, 0.7, 0, s * -0.35, 1, 1, 0.45))),
    ]),
  leg: () => leg(0.32, 0.065, 0x8a5a58, 0xf0a8a4),
};

const chicken: AnimalModel = {
  neck: [0, 0.1, 0.16],
  hips: [[0.07, -0.12, 0.02], [-0.07, -0.12, 0.02]],
  graze: 1.3,
  body: () =>
    merged([
      painted(loft([{ at: -0.36, w: 0.03, d: 0.07, o: 0.22 }, { at: -0.2, w: 0.13, d: 0.15, o: 0.08 }, { at: 0.02, w: 0.18, d: 0.18 }, { at: 0.2, w: 0.1, d: 0.12, o: 0.06 }], { along: 'z', smooth: 2, crease: 1.4 }), WHITE),
      ...[-0.3, 0, 0.3].map((a) => painted(ball(0.09, 7), 0xd8d0c8, at(a * 0.15, 0.27, -0.34, -0.6, 0, a, 0.35, 1.5, 0.8))),
      ...BOTH.map((s) => painted(ball(0.14, 8), 0xe8e0d8, at(s * 0.17, 0.02, -0.03, 0.2, 0, 0, 0.35, 0.75, 1.15))),
    ]),
  head: () =>
    merged([
      painted(loft([{ at: -0.05, w: 0.09, d: 0.09 }, { at: 0.12, w: 0.07, d: 0.07, o: 0.03 }, { at: 0.2, w: 0.095, d: 0.1, o: 0.04 }, { at: 0.32, w: 0.05, d: 0.06, o: 0.04 }], { smooth: 2, crease: 1.4 }), WHITE),
      painted(new THREE.ConeGeometry(0.035, 0.11, 7), 0xffa52e, at(0, 0.21, 0.18, Math.PI / 2)),
      ...[0.09, 0.03, -0.03].map((z) => painted(ball(0.04, 7), 0xe0392e, at(0, 0.34, z, 0, 0, 0, 0.5, 1.2, 1))),
      painted(ball(0.035, 7), 0xe0392e, at(0, 0.13, 0.14, 0, 0, 0, 0.6, 1.4, 0.7)),
      ...eyes(0.08, 0.24, 0.08, 0.02),
    ]),
  leg: () => merged([bar([0, 0, 0], [0, -0.22, 0], 0.018, 0xffa52e), ...[-0.5, 0, 0.5].map((a) => bar([0, -0.22, 0], [Math.sin(a) * 0.1, -0.235, Math.cos(a) * 0.1], 0.016, 0xffa52e))]),
};

const MANE = 0x3a2a22;

/** A horse with a dark mane and tail. The neck is part of the head, so it bends with it. */
const horse: AnimalModel = {
  neck: [0, 0.22, 0.7],
  hips: four(0.2, -0.08, 0.55, -0.55),
  graze: 1.1,
  saddle: [0, 0.46, 0.05],
  body: () =>
    merged([
      painted(
        loft(
          [{ at: -0.9, w: 0.14, d: 0.16, o: 0.16 }, { at: -0.78, w: 0.3, d: 0.33, o: 0.1 }, { at: -0.3, w: 0.33, d: 0.36, o: 0.05 }, { at: 0.35, w: 0.32, d: 0.36, o: 0.06 }, { at: 0.75, w: 0.27, d: 0.34, o: 0.12 }, { at: 0.9, w: 0.14, d: 0.2, o: 0.2 }],
          { sides: 28, along: 'z', square: 2.3, smooth: 6, crease: 1.4 },
        ),
        WHITE,
      ),
      hose([[0, 0.25, -0.86], [0, 0.12, -1.05], [0, -0.3, -1.12], [0, -0.55, -1.06]], 0.07, MANE, SATIN, 10),
      // A saddle with a blanket under it.
      painted(roundBox(0.62, 0.05, 0.7, 0.02), 0xb8433a, at(0, 0.4, 0.02)),
      painted(loft([{ at: -0.26, w: 0.3, d: 0.08, o: 0.08 }, { at: 0, w: 0.33, d: 0.07 }, { at: 0.24, w: 0.26, d: 0.12, o: 0.08 }], { along: 'z', smooth: 2, square: 3 }), 0x6b4226, at(0, 0.45, 0.05), SATIN),
    ]),
  head: () =>
    merged([
      // The neck, rising forward from the shoulders.
      painted(loft([{ at: -0.12, w: 0.17, d: 0.26 }, { at: 0.25, w: 0.14, d: 0.2, o: 0.14 }, { at: 0.62, w: 0.11, d: 0.15, o: 0.3 }], { sides: 14, smooth: 2, crease: 1.4 }), WHITE),
      hose([[0, -0.02, -0.18], [0, 0.3, -0.04], [0, 0.66, 0.16]], 0.06, MANE, SATIN, 8),
      painted(
        loft([{ at: 0.18, w: 0.12, d: 0.16 }, { at: 0.35, w: 0.12, d: 0.14, o: -0.02 }, { at: 0.62, w: 0.1, d: 0.1, o: -0.08 }, { at: 0.75, w: 0.09, d: 0.08, o: -0.1 }], { along: 'z', smooth: 2, crease: 1.4 }),
        (_x, _y, z) => (z > 0.66 ? 0x4a3c38 : WHITE),
        at(0, 0.68, 0.12),
      ),
      ...BOTH.map((s) => painted(new THREE.ConeGeometry(0.045, 0.16, 7), WHITE, at(s * 0.07, 0.86, 0.3, -0.2, 0, s * -0.25))),
      ...eyes(0.11, 0.74, 0.42, 0.028),
      ...BOTH.map((s) => painted(ball(0.02, 6), INK, at(s * 0.045, 0.6, 0.87))),
      // Reins.
      hose([[0.1, 0.6, 0.72], [0.09, 0.4, 0.2], [0.05, 0.1, -0.2]], 0.012, 0x5a3a2a, SATIN, 8),
      hose([[-0.1, 0.6, 0.72], [-0.09, 0.4, 0.2], [-0.05, 0.1, -0.2]], 0.012, 0x5a3a2a, SATIN, 8),
    ]),
  leg: () => leg(0.86, 0.085, HOOF),
};

export const ANIMAL_MODELS: Record<SpeciesId, AnimalModel> = { cow, sheep, pig, chicken, horse };

const SKIN = [0xf2c9a0, 0xd9a274, 0xa86e48, 0x7a4a2e];
const DENIM = 0x3d5a94;
const HAT = 0x8a5a36;

/**
 * Somebody riding, sitting at the origin, facing +z, holding the reins with one hand and the other up in the air.
 * `shirt` is white, to be tinted; `rest` has its own colors.
 */
export const RIDER = {
  shirt: (): Geo =>
    merged([
      painted(loft([{ at: 0.04, w: 0.19, d: 0.13 }, { at: 0.3, w: 0.2, d: 0.13 }, { at: 0.52, w: 0.22, d: 0.13 }, { at: 0.6, w: 0.12, d: 0.08 }], { sides: 12, smooth: 1 }), WHITE),
      bar([0.2, 0.52, 0], [0.34, 0.75, 0.05], 0.055, WHITE),
      bar([-0.2, 0.52, 0], [-0.22, 0.32, 0.22], 0.055, WHITE),
    ]),
  rest: (skin: number): Geo =>
    merged([
      // Legs astride, down the animal's sides.
      ...BOTH.flatMap((s) => [bar([s * 0.12, 0.05, 0], [s * 0.3, -0.12, 0.18], 0.07, DENIM), bar([s * 0.3, -0.12, 0.18], [s * 0.34, -0.5, 0.12], 0.06, DENIM), painted(roundBox(0.1, 0.1, 0.2, 0.03), 0x4a2e1e, at(s * 0.34, -0.55, 0.16))]),
      painted(roundBox(0.3, 0.06, 0.18, 0.02), 0x5a3a2a, at(0, 0.06, 0)), // belt
      bar([0.34, 0.75, 0.05], [0.4, 0.95, 0.06], 0.045, skin),
      bar([-0.22, 0.32, 0.22], [-0.2, 0.3, 0.4], 0.045, skin),
      painted(ball(0.15, 12), skin, at(0, 0.78, 0.02)),
      painted(ball(0.05, 6), 0x5a3a2a, at(0, 0.7, 0.14)), // a moustache, of course
      // The hat: a crown with a dent, and a brim curled up at the sides.
      painted(loft([{ at: 0, w: 0.13, d: 0.15 }, { at: 0.13, w: 0.12, d: 0.14 }, { at: 0.16, w: 0.06, d: 0.1 }], { sides: 12, smooth: 1 }), HAT, at(0, 0.88, 0.02), SATIN),
      painted(new THREE.CylinderGeometry(0.3, 0.3, 0.025, 18), HAT, at(0, 0.89, 0.02, 0, 0, 0, 1, 1, 0.9)),
      painted(new THREE.TorusGeometry(0.135, 0.02, 5, 14), 0x2a1a14, at(0, 0.9, 0.02, Math.PI / 2)),
    ]),
  skins: SKIN,
};
