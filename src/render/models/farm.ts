import * as THREE from 'three';
import { at, dusty, merged, painted, type Paint } from '../geometry';
import { CHROME, LIT, MATTE, PAINT, SATIN, type Finish } from '../modelMaterial';
import { ball, bar, hose, loft, roundBox } from './shapes';

type Geo = THREE.BufferGeometry;
const { PI, sin, cos } = Math;
const BOTH = [-1, 1] as const;

const WHITE = 0xf6f1e6;
const BARN_RED = 0xb2402f;
const ROOF = 0x5b5663;
const STEEL = 0xcfd3dc;
const WARM = 0xffcf7a;
const WOOD = 0x8a6444;
const STONE = 0x9a948f;

/** A box with rounded edges, for things you see up close. */
export const block = (w: number, h: number, d: number, color: number, place: THREE.Matrix4, finish: Finish = MATTE, r = 0.05): Geo =>
  painted(roundBox(w, h, d, r), color, place, finish);
/** A plain box, for the many boards that are too thin to show an edge. */
export const board = (w: number, h: number, d: number, color: number, place: THREE.Matrix4, finish: Finish = MATTE): Geo =>
  painted(new THREE.BoxGeometry(w, h, d), color, place, finish);

/** A flat outline, pulled along z. Its middle is at z = 0. */
export function prism(outline: readonly (readonly [number, number])[], length: number, paint: Paint, place?: THREE.Matrix4, finish: Finish = MATTE): Geo {
  const shape = new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x, y)));
  const g = new THREE.ExtrudeGeometry(shape, { depth: length, bevelEnabled: false, steps: 1 });
  return painted(g.translate(0, 0, -length / 2), paint, place, finish);
}

/** A roof of even thickness over one half of an outline, given from the eaves up to the ridge, and mirrored. */
export function roof(half: readonly (readonly [number, number])[], thick: number, length: number, color: number, place?: THREE.Matrix4): Geo {
  const ridge = half.at(-1)!;
  const under = [...half, ...half.slice(0, -1).reverse().map(([x, y]) => [-x, y] as const)];
  const over = under.map(([x, y]) => [x * (1 + thick / Math.abs(half[0]![0])), y + thick * (x === ridge[0] ? 1.15 : 1)] as const);
  return prism([...under, ...over.reverse()], length, color, place, SATIN);
}

/** A lit window with a frame and bars, facing +z. */
export const window_ = (w: number, h: number, place: THREE.Matrix4, frame = WHITE, lit = true): Geo[] => [
  block(w + 0.24, h + 0.24, 0.1, frame, place, MATTE, 0.03),
  painted(new THREE.BoxGeometry(w, h, 0.14), lit ? WARM : 0x2c3550, place, lit ? LIT : CHROME),
  board(w, 0.06, 0.18, frame, place),
  board(0.06, h, 0.18, frame, place),
];

/** Boards nailed over the joints of a wall, along z, on the side that `side` says. */
const battens = (x: number, height: number, length: number, color: number, gap = 0.9): Geo[] =>
  Array.from({ length: Math.floor(length / gap) }, (_, i) => board(0.06, height, 0.09, color, at(x, height / 2 + 0.2, (i + 0.5) * gap - length / 2)));

/** A red barn with white trim. The doors face +z. */
export function barn(): Geo {
  const walls = [[4.4, 0], [4.4, 4], [3.1, 6], [0, 7.2], [-3.1, 6], [-4.4, 4], [-4.4, 0]] as const;
  const edge = (from: readonly [number, number], to: readonly [number, number], z: number): Geo[] =>
    BOTH.map((s) => bar([s * from[0], from[1], z], [s * to[0], to[1], z], 0.1, WHITE, MATTE, 0.1, 5));
  const front = (z: number): Geo[] => [...edge([4.4, 0.2], [4.4, 4], z), ...edge([4.5, 3.95], [3.15, 6.05], z), ...edge([3.15, 6.05], [0, 7.25], z)];
  const door = (s: number): Geo[] => [
    block(1.5, 3, 0.14, 0x9a3628, at(s * 0.8, 1.6, 6), MATTE, 0.03),
    ...[0.2, 3].map((y) => board(1.5, 0.16, 0.1, WHITE, at(s * 0.8, y, 6.1))),
    ...[0.12, 1.48].map((x) => board(0.16, 2.9, 0.1, WHITE, at(s * x, 1.6, 6.1))),
    bar([s * 0.15, 0.25, 6.1], [s * 1.45, 2.95, 6.1], 0.07, WHITE, MATTE, 0.07, 4),
    bar([s * 1.45, 0.25, 6.1], [s * 0.15, 2.95, 6.1], 0.07, WHITE, MATTE, 0.07, 4),
  ];
  return dusty(
    merged([
      prism(walls, 11.8, BARN_RED),
      board(9.1, 0.4, 12.1, STONE, at(0, 0.2, 0)),
      roof([[4.75, 3.75], [3.2, 6.1], [0, 7.32]], 0.2, 12.7, ROOF),
      ...BOTH.flatMap((s) => battens(s * 4.42, 3.7, 11.6, 0x9a3628)),
      ...BOTH.flatMap((s) => front(s * 5.95)),
      ...BOTH.flatMap(door),
      // The hayloft, with a light on and a beam to hoist things up.
      ...window_(1.5, 1.3, at(0, 4.9, 5.93)),
      bar([0, 6.75, 5.6], [0, 6.75, 7.1], 0.1, WOOD),
      bar([0, 6.75, 6.9], [0, 6.1, 6.9], 0.03, 0x3a3138),
      ...BOTH.flatMap((s) => [-3, 0, 3].flatMap((z) => window_(0.8, 0.8, at(s * 4.42, 2.1, z, 0, (s * PI) / 2)))),
      // A cupola with a weather vane.
      block(1.1, 1, 1.1, WHITE, at(0, 7.75, 0)),
      painted(new THREE.ConeGeometry(0.95, 0.8, 4), ROOF, at(0, 8.6, 0, 0, PI / 4), SATIN),
      bar([0, 8.9, 0], [0, 9.6, 0], 0.03, 0x3a3138),
      bar([-0.4, 9.5, 0], [0.4, 9.5, 0], 0.035, 0x3a3138, MATTE, 0.01),
    ]),
    0,
    1.6,
    0.5,
  );
}

/** A tall grain silo with a shiny dome. */
export function silo(): Geo {
  const ribs = Array.from({ length: 7 }, (_, i) => painted(new THREE.TorusGeometry(1.82, 0.045, 4, 24), 0xa9adb8, at(0, 0.9 + i, 0, PI / 2), SATIN));
  return dusty(
    merged([
      painted(new THREE.CylinderGeometry(2, 2.05, 0.4, 24), STONE, at(0, 0.2, 0)),
      painted(new THREE.CylinderGeometry(1.8, 1.8, 7, 28, 1, true), 0xd9d5cd, at(0, 3.8, 0), SATIN),
      ...ribs,
      painted(new THREE.SphereGeometry(1.86, 28, 8, 0, PI * 2, 0, PI / 2), STEEL, at(0, 7.2, 0, 0, 0, 0, 1, 0.75, 1), CHROME),
      painted(new THREE.CylinderGeometry(0.25, 0.3, 0.3, 10), STEEL, at(0, 8.6, 0), CHROME),
      // The ladder and the chute.
      ...BOTH.map((s) => bar([s * 0.22, 0.3, 1.92], [s * 0.22, 7.4, 1.92], 0.035, 0x6f7480)),
      ...Array.from({ length: 14 }, (_, i) => bar([-0.22, 0.6 + i * 0.5, 1.92], [0.22, 0.6 + i * 0.5, 1.92], 0.025, 0x6f7480, MATTE, 0.025, 4)),
      hose([[1.2, 7.6, -1], [2, 7, -1.6], [2.1, 4, -1.8], [2.1, 0.8, -1.8]], 0.16, STEEL, SATIN),
    ]),
    0,
    1.4,
    0.5,
  );
}

/** Two floors, a wide porch and a chimney. The door faces +z. */
export function farmhouse(): Geo {
  const wall = 0xf3ead6;
  return dusty(
    merged([
      board(8.2, 0.5, 5.2, STONE, at(0, 0.25, -0.6)),
      prism([[2.5, 0.3], [2.5, 3.9], [0, 5.5], [-2.5, 3.9], [-2.5, 0.3]], 8, wall, at(0, 0, -0.6, 0, PI / 2)),
      roof([[2.95, 3.6], [0, 5.5]], 0.18, 8.7, 0x6f7f8f, at(0, 0, -0.6, 0, PI / 2)),
      ...Array.from({ length: 6 }, (_, i) => board(8.06, 0.04, 5.06, 0xd9ceb6, at(0, 0.85 + i * 0.52, -0.6))), // clapboard
      // A gable over the door.
      prism([[1.4, 3.4], [1.4, 4], [0, 5.1], [-1.4, 4], [-1.4, 3.4]], 2.4, wall, at(0, 0, 0.75)),
      roof([[1.7, 3.8], [0, 5.1]], 0.14, 2.8, 0x6f7f8f, at(0, 0, 0.7)),
      ...window_(0.8, 0.8, at(0, 4.05, 1.95)),
      ...[-2.7, 2.7].flatMap((x) => [...window_(1, 1.2, at(x, 1.85, 1.92)), ...window_(0.9, 0.5, at(x, 3.35, 1.92))]),
      ...[-2.4, 0, 2.4].flatMap((x) => window_(0.9, 1.1, at(x, 1.9, -3.12, 0, PI), WHITE, x !== 0)),
      ...BOTH.flatMap((s) => [...window_(0.9, 1.1, at(s * 4.02, 1.9, -0.6, 0, (s * PI) / 2)), ...window_(0.8, 0.9, at(s * 4.02, 3.75, -0.6, 0, (s * PI) / 2), WHITE, s > 0)]),
      // The porch.
      block(8.2, 0.3, 1.5, 0xa58a6c, at(0, 0.32, 2.6)),
      board(1.6, 0.18, 0.5, 0xa58a6c, at(0, 0.1, 3.5)),
      block(8.4, 0.14, 1.8, 0x6f7f8f, at(0, 2.85, 2.65, 0.14), SATIN),
      ...[-4, -1.4, 1.4, 4].map((x) => bar([x, 0.4, 3.2], [x, 2.75, 3.2], 0.09, WHITE, MATTE, 0.09, 8)),
      ...BOTH.flatMap((s) => [board(2.5, 0.07, 0.07, WHITE, at(s * 2.7, 1.15, 3.2)), ...[0, 1, 2, 3, 4, 5].map((i) => board(0.05, 0.75, 0.05, WHITE, at(s * (1.7 + i * 0.4), 0.8, 3.2)))]),
      block(1.1, 2.1, 0.14, 0x3f7f86, at(0, 1.5, 1.92), PAINT, 0.04),
      painted(ball(0.12, 8), WARM, at(0.95, 2.1, 2.02), LIT),
      block(0.75, 2.4, 0.75, 0xa5563f, at(2.6, 5.1, -1.6)),
      block(0.95, 0.2, 0.95, STONE, at(2.6, 6.35, -1.6)),
    ]),
    0,
    1.2,
    0.45,
  );
}

/** One piece of fence, 3 m long, along x. */
export const fence = (): Geo =>
  merged([
    ...[-1.45, 0].map((x) => block(0.16, 1.2, 0.16, WHITE, at(x, 0.55, 0))),
    ...[0.42, 0.88].map((y, i) => board(3, 0.16, 0.06, WHITE, at(0, y, i * 0.02 + 0.08))),
  ]);

/** A round bale lying on its side. Half a meter of it stands for 1 unit, like every box. */
export function hayBale(): Geo {
  const straw = (x: number, y: number, z: number): number => (Math.abs(sin(x * 9 + y * 23 + z * 17)) > 0.5 ? 0xe0bb5c : 0xd0a548);
  const rolled = Array.from({ length: 4 }, (_, i) => painted(new THREE.TorusGeometry(0.2 + i * 0.2, 0.035, 4, 18), 0xb98f3c, at(0, 0, 0)));
  const ends = BOTH.flatMap((s) => rolled.map((g) => g.clone().applyMatrix4(at(s * 0.98, 0, 0, 0, PI / 2))));
  for (const g of rolled) g.dispose();
  return merged([
    painted(
      loft([{ at: -1, w: 0.9, d: 0.9 }, { at: -0.9, w: 1, d: 1 }, { at: 0.9, w: 1, d: 1 }, { at: 1, w: 0.9, d: 0.9 }], { sides: 24, along: 'z', ripple: (a) => 1 - 0.02 * Math.abs(sin(a * 12)) }),
      straw,
      at(0, 0, 0, 0, PI / 2),
    ),
    ...ends,
    ...[-0.5, 0, 0.5].map((x) => painted(new THREE.TorusGeometry(1.005, 0.02, 4, 24), 0xf2e6c4, at(x, 0, 0, 0, PI / 2))),
  ]);
}

/** A leaf that rises, bends over and hangs down. */
function leaf(color: number, turn: number, from: number, rise: number, reach: number, width: number, steps = 3): Geo {
  const points: number[] = [];
  const spine = Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps;
    return { out: t * reach, y: from + sin(t * PI * 0.72) * rise, w: width * sin(PI * (0.18 + t * 0.82)) };
  });
  for (let i = 0; i < steps; i++) {
    const [a, b] = [spine[i]!, spine[i + 1]!];
    const corners = [[a.out, a.y, -a.w], [a.out, a.y, a.w], [b.out, b.y, -b.w], [b.out, b.y, b.w]] as const;
    // Both sides, because leaves can be seen from below.
    for (const k of [0, 1, 2, 2, 1, 3, 2, 1, 0, 3, 1, 2]) points.push(...corners[k]!);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  // Lit from above on both sides, so that a field has one even tone.
  g.setAttribute('normal', new THREE.Float32BufferAttribute(points.map((_, i) => [0.25, 0.95, 0.15][i % 3]!), 3));
  return painted(g, color, at(0, 0, 0, 0, turn));
}

/** Two stalks of corn with cobs. */
export const corn = (simple = false): Geo =>
  merged([
    ...BOTH.flatMap((s) =>
      [
        bar([0, 0, 0], [0, 2.05, 0], 0.05, 0x6f9a3c, MATTE, 0.03, simple ? 3 : 5),
        ...Array.from({ length: simple ? 5 : 8 }, (_, i) => leaf([0x5f9a3a, 0x7ab648, 0x4f8834][i % 3]!, i * 2.4 + s, 0.25 + i * (simple ? 0.34 : 0.21), 0.5, 0.85 - i * 0.045, simple ? 0.19 : 0.14, simple ? 2 : 3)),
        painted(new THREE.ConeGeometry(0.1, 0.45, simple ? 3 : 6), 0xf5c93f, at(0.13, 1.25, 0.04, 0, 0, -0.35)),
        painted(new THREE.ConeGeometry(0.1, 0.45, simple ? 3 : 5), 0xe0bd70, at(0, 2.2, 0)),
      ].map((g) => g.applyMatrix4(at(s * 0.2, 0, s * 0.24, 0, s, s * 0.06, s > 0 ? 1 : 0.88))),
    ),
  ]);

/** A thick tuft of ripe wheat. */
export const wheat = (simple = false): Geo =>
  merged(
    Array.from({ length: simple ? 6 : 9 }, (_, i) => {
      const a = i * 2.4;
      const out = 0.12 + (i % 3) * 0.17;
      const [x, z] = [cos(a) * out * 1.2, sin(a) * out * 1.5];
      const lean = 1.25;
      return [
        bar([x, 0, z], [x * lean, 0.72, z * lean], 0.05, 0xc9a24a, MATTE, 0.03, simple ? 3 : 4),
        painted(new THREE.ConeGeometry(simple ? 0.13 : 0.1, 0.4, simple ? 3 : 5), i % 2 ? 0xf0cb66 : 0xe3b850, at(x * lean, 0.85, z * lean, sin(a) * 0.2, 0, -cos(a) * 0.2)),
      ];
    }).flat(),
  );

/** A fat cabbage, with its outer leaves spread on the ground. */
export const cabbage = (simple = false): Geo =>
  merged([
    painted(ball(0.27, simple ? 6 : 8), 0xb4d67a, at(0, 0.28, 0)),
    ...Array.from({ length: 6 }, (_, i) => leaf(i % 2 ? 0x6fae5a : 0x86c06a, i * 1.05, 0.08, 0.26, 0.5, 0.22, simple ? 2 : 3)),
  ]);
