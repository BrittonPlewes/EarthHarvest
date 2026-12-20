import * as THREE from 'three';
import { at, dusty, merged, painted } from '../geometry';
import { CHROME, LIT, MATTE, NEON, PAINT, SATIN } from '../modelMaterial';
import { board, block, prism, roof, window_ } from './farm';
import { ball, bar, hose, loft, roundBox } from './shapes';

type Geo = THREE.BufferGeometry;
const { PI } = Math;
const BOTH = [-1, 1] as const;

const WHITE = 0xf6f1e6;
const STONE = 0x9a948f;
const SLATE = 0x5b5663;
const WARM = 0xffcf7a;
const STEEL = 0xcfd3dc;

/** A small family home. The walls are pale, so that each house can be tinted. The door faces +z. */
export function townhouse(): Geo {
  const wall = 0xf7f3ea;
  return dusty(
    merged([
      board(7.2, 0.5, 5.7, STONE, at(0, 0.25, -0.3)),
      prism([[2.75, 0.3], [2.75, 3.4], [0, 5.3], [-2.75, 3.4], [-2.75, 0.3]], 7, wall, at(0, 0, -0.3, 0, PI / 2)),
      roof([[3.2, 3.1], [0, 5.3]], 0.18, 7.6, 0x7a4a44, at(0, 0, -0.3, 0, PI / 2)),
      ...[-2.2, 2.2].flatMap((x) => [
        ...window_(1.1, 1.2, at(x, 1.9, 2.46)),
        ...BOTH.map((s) => board(0.34, 1.35, 0.08, 0x5f7f78, at(x + s * 0.86, 1.9, 2.5))), // shutters
        block(1.3, 0.22, 0.3, 0x8a5a3a, at(x, 1.1, 2.6)), // flowers under the window
        ...[-0.4, 0, 0.4].map((f, i) => painted(ball(0.15, 6), [0xff6f91, 0xffd166, 0xff8f5a][i]!, at(x + f, 1.28, 2.62))),
      ]),
      ...[-2, 0.4, 2.3].flatMap((x, i) => window_(0.9, 1, at(x, 1.9, -3.07, 0, PI), WHITE, i !== 1)),
      ...BOTH.flatMap((s) => [...window_(0.9, 1.1, at(s * 3.52, 1.9, -0.3, 0, (s * PI) / 2)), ...window_(0.7, 0.8, at(s * 3.52, 3.8, -0.3, 0, (s * PI) / 2), WHITE, s < 0)]),
      // The front door, under a little roof.
      block(1.15, 2.1, 0.16, 0xb8433a, at(0, 1.45, 2.46), PAINT, 0.04),
      block(1.5, 0.28, 0.9, STONE, at(0, 0.2, 2.85)),
      roof([[1, 2.65], [0, 3.2]], 0.12, 1.2, 0x7a4a44, at(0, 0, 2.9)),
      ...BOTH.map((s) => bar([s * 0.85, 0.3, 3.35], [s * 0.85, 2.7, 3.35], 0.07, WHITE, MATTE, 0.07, 6)),
      painted(ball(0.12, 8), WARM, at(0.85, 2.15, 2.56), LIT),
      // A dormer window in the roof.
      prism([[0.7, 3.6], [0.7, 4.3], [0, 4.9], [-0.7, 4.3], [-0.7, 3.6]], 1.6, wall, at(1.5, 0, 1.1)),
      roof([[0.9, 4.15], [0, 4.9]], 0.1, 1.9, 0x7a4a44, at(1.5, 0, 1.1)),
      ...window_(0.6, 0.6, at(1.5, 4.1, 1.91)),
      block(0.7, 2, 0.7, 0xa5563f, at(-2.2, 5, -1.2)),
      block(0.9, 0.18, 0.9, STONE, at(-2.2, 6.05, -1.2)),
    ]),
    0,
    1,
    0.4,
  );
}

/** The general store: a tall false front, big windows and a striped awning. The door faces +z. */
export function store(): Geo {
  const wall = 0xd9a05a;
  const trim = 0x3f6f78;
  return dusty(
    merged([
      board(9.6, 0.4, 5.8, STONE, at(0, 0.2, -0.2)),
      block(9.2, 3.2, 5.2, wall, at(0, 1.9, -0.3)),
      block(9, 0.2, 4.9, SLATE, at(0, 3.55, -0.4)),
      // The false front.
      prism([[4.7, 0.3], [4.7, 4.2], [2.6, 4.2], [2.2, 4.85], [-2.2, 4.85], [-2.6, 4.2], [-4.7, 4.2], [-4.7, 0.3]], 0.35, 0xe6b46c, at(0, 0, 2.35)),
      block(5, 0.18, 0.55, trim, at(0, 4.9, 2.38)),
      ...BOTH.map((s) => block(2.2, 0.16, 0.5, trim, at(s * 3.65, 4.26, 2.38))),
      // The sign, lit by three lamps. A cup, a loaf and an apple: everyone can read those.
      block(4, 0.95, 0.14, trim, at(0, 4.1, 2.6), SATIN),
      painted(roundBox(3.7, 0.7, 0.06, 0.03), 0xfff3d6, at(0, 4.1, 2.68), { gloss: 0, glow: 0.35 }),
      painted(new THREE.CylinderGeometry(0.2, 0.15, 0.34, 10), 0xc8443a, at(-1.2, 4.08, 2.74)),
      painted(loft([{ at: -0.34, w: 0.12, d: 0.1 }, { at: -0.2, w: 0.2, d: 0.18 }, { at: 0.2, w: 0.2, d: 0.18 }, { at: 0.34, w: 0.12, d: 0.1 }], { along: 'z' }), 0xc98d4b, at(0, 4.06, 2.74, 0, PI / 2)),
      painted(ball(0.22, 10), 0x7fb24a, at(1.2, 4.06, 2.74)),
      ...[-1.4, 0, 1.4].flatMap((x) => [hose([[x, 4.75, 2.5], [x, 5.05, 2.8], [x, 4.85, 3.1]], 0.03, 0x3a3138), painted(new THREE.ConeGeometry(0.16, 0.2, 10), WARM, at(x, 4.75, 3.12), LIT)]),
      // Shop windows.
      ...[-2.9, 2.9].flatMap((x) => [
        ...window_(2.5, 1.5, at(x, 1.65, 2.52), WHITE),
        ...[-0.7, 0, 0.7].map((g, i) => painted(ball(0.2, 7), [0xe88f3a, 0xc8443a, 0x7fb24a][i]!, at(x + g, 1.1, 2.62))),
      ]),
      ...Array.from({ length: 13 }, (_, i) => board(0.68, 0.06, 1.3, i % 2 ? 0xfaf4e8 : 0xc8443a, at(-4.08 + i * 0.68, 2.85, 3, 0.35))),
      block(1.3, 2.2, 0.14, trim, at(0, 1.4, 2.54), PAINT, 0.04),
      painted(new THREE.BoxGeometry(0.85, 1, 0.18), WARM, at(0, 1.8, 2.56), LIT),
      ...[-2, 2].flatMap((x) => window_(1, 1, at(x, 2, -2.92, 0, PI), WHITE, x > 0)),
      ...BOTH.flatMap((s) => window_(1.1, 1, at(s * 4.62, 2, -0.3, 0, (s * PI) / 2))),
      // Barrels and crates outside.
      ...[-4.2, -3.5].map((x) => painted(loft([{ at: 0.3, w: 0.26, d: 0.26 }, { at: 0.7, w: 0.33, d: 0.33 }, { at: 1.1, w: 0.26, d: 0.26 }], { sides: 12, smooth: 1 }), 0x8a5a3a, at(x, 0, 3.1))),
      block(0.7, 0.5, 0.6, 0xb98a5a, at(3.9, 0.6, 3.1)),
      block(1.3, 0.8, 1.1, STEEL, at(2, 3.95, -1), SATIN),
    ]),
    0,
    1,
    0.4,
  );
}

/** A white church. The steeple and the doors are at the front, +z. */
export function church(): Geo {
  const glass = [0xff8f6b, 0x7fd1ff, 0xffe07a, 0xb48fff];
  const arched = (x: number, z: number, turn: number, i: number): Geo[] => [
    block(0.95, 1.9, 0.1, 0xd9d2c4, at(x, 2, z, 0, turn)),
    painted(new THREE.CylinderGeometry(0.47, 0.47, 0.1, 14), 0xd9d2c4, at(x, 2.95, z, 0, turn).multiply(at(0, 0, 0, PI / 2))),
    painted(new THREE.BoxGeometry(0.66, 1.75, 0.16), glass[i % 4]!, at(x, 2, z, 0, turn), LIT),
    painted(new THREE.CylinderGeometry(0.33, 0.33, 0.16, 14), glass[(i + 1) % 4]!, at(x, 2.9, z, 0, turn).multiply(at(0, 0, 0, PI / 2)), LIT),
  ];
  return dusty(
    merged([
      board(6.1, 0.5, 9.7, STONE, at(0, 0.25, -0.8)),
      prism([[2.85, 0.3], [2.85, 3.9], [0, 6.6], [-2.85, 3.9], [-2.85, 0.3]], 9.4, WHITE, at(0, 0, -0.8)),
      roof([[3.3, 3.5], [0, 6.6]], 0.2, 9.9, SLATE, at(0, 0, -0.8)),
      ...BOTH.flatMap((s) => [-4, -1.6, 0.8].flatMap((z, i) => arched(s * 2.86, z, (s * PI) / 2, i + (s > 0 ? 2 : 0)))),
      // The steeple.
      block(2.5, 7.6, 2.2, WHITE, at(0, 4, 4.3)),
      block(2.8, 0.22, 2.5, 0xd9d2c4, at(0, 5.6, 4.3)),
      block(2.8, 0.22, 2.5, 0xd9d2c4, at(0, 7.8, 4.3)),
      ...BOTH.flatMap((s) => [board(0.12, 1.2, 1, 0x3a3545, at(s * 1.25, 6.7, 4.3)), board(1.1, 1.2, 0.12, 0x3a3545, at(0, 6.7, 4.3 + s * 1.1))]),
      painted(new THREE.ConeGeometry(1.75, 2.5, 4), SLATE, at(0, 9.1, 4.3, 0, PI / 4), SATIN),
      bar([0, 10.2, 4.3], [0, 11, 4.3], 0.05, 0xffd166, CHROME),
      bar([-0.22, 10.75, 4.3], [0.22, 10.75, 4.3], 0.05, 0xffd166, CHROME),
      // The doors, below a round window.
      ...BOTH.map((s) => block(0.72, 2.2, 0.14, 0x8a5a3a, at(s * 0.38, 1.5, 5.42))),
      painted(new THREE.CylinderGeometry(0.6, 0.6, 0.14, 20), 0xffe07a, at(0, 4.3, 5.4, PI / 2), LIT),
      painted(new THREE.TorusGeometry(0.62, 0.09, 6, 22), 0xd9d2c4, at(0, 4.3, 5.46)),
      ...[0, PI / 2].map((a) => board(1.2, 0.07, 0.18, 0xd9d2c4, at(0, 4.3, 5.42, 0, 0, a))),
      ...[0, 1].map((i) => block(2.2 + i * 0.7, 0.2, 0.5, STONE, at(0, 0.35 - i * 0.2, 5.65 + i * 0.4))),
    ]),
    0,
    1.2,
    0.4,
  );
}

/** A round tank on tall legs. */
export function waterTower(): Geo {
  const feet = [0, 1, 2, 3].map((i) => PI / 4 + (i * PI) / 2);
  const spot = (a: number, r: number, y: number): [number, number, number] => [Math.cos(a) * r, y, Math.sin(a) * r];
  return dusty(
    merged([
      ...feet.map((a) => bar(spot(a, 2, 0), spot(a, 1.45, 5.4), 0.12, 0x7f8694, SATIN, 0.1, 8)),
      ...feet.flatMap((a, i) => {
        const b = feet[(i + 1) % 4]!;
        return [bar(spot(a, 1.75, 2.5), spot(b, 1.75, 2.5), 0.05, 0x7f8694), bar(spot(a, 1.95, 0.4), spot(b, 1.75, 2.5), 0.035, 0x7f8694), bar(spot(b, 1.75, 2.5), spot(a, 1.5, 5), 0.035, 0x7f8694)];
      }),
      bar([0, 0, 0], [0, 5.4, 0], 0.16, STEEL, SATIN, 0.16, 8),
      painted(new THREE.CylinderGeometry(2.1, 2.1, 0.14, 24), 0x6f7480, at(0, 5.4, 0)),
      painted(
        loft([{ at: 5.45, w: 1.7, d: 1.7 }, { at: 5.8, w: 1.85, d: 1.85 }, { at: 8.1, w: 1.85, d: 1.85 }, { at: 8.2, w: 1.98, d: 1.98 }, { at: 9.4, w: 0.1, d: 0.1 }], { sides: 28, crease: 0.5 }),
        (_x, y) => (y > 8.15 ? 0xc8553f : y > 6.5 && y < 7.4 ? 0x6fb0c0 : 0xeae6dc),
        undefined,
        SATIN,
      ),
      ...[6.1, 7.9].map((y) => painted(new THREE.TorusGeometry(1.87, 0.04, 4, 28), STEEL, at(0, y, 0, PI / 2), CHROME)),
    ]),
    0,
    1.2,
    0.4,
  );
}

/** A lamp on a curved arm that reaches forward, +z. */
export const streetLamp = (): Geo =>
  merged([
    painted(loft([{ at: 0, w: 0.26, d: 0.26 }, { at: 0.5, w: 0.2, d: 0.2 }, { at: 0.6, w: 0.1, d: 0.1 }], { sides: 10 }), 0x3f4a50),
    bar([0, 0.4, 0], [0, 5.6, 0], 0.085, 0x3f4a50, PAINT, 0.065, 8),
    hose([[0, 5.5, 0], [0, 6.1, 0.1], [0, 6.35, 0.5], [0, 6.2, 0.95]], 0.055, 0x3f4a50, PAINT),
    painted(new THREE.ConeGeometry(0.42, 0.3, 14, 1), 0x3f4a50, at(0, 6.2, 0.95), PAINT),
    painted(ball(0.24, 10), 0xfff0c2, at(0, 6.02, 0.95), NEON),
  ]);
