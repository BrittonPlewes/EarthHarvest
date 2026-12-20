import * as THREE from 'three';
import { createRng } from '../../core/rng';
import { at, dusty, merged, painted } from '../geometry';
import { CHROME, GLASS, LIT, MATTE, NEON, PAINT, SATIN, type Finish } from '../modelMaterial';
import { board, block } from './farm';
import { ball, bar, hose, loft, roundBox, type Point } from './shapes';

type Geo = THREE.BufferGeometry;
const { PI } = Math;
const BOTH = [-1, 1] as const;

const STONE = 0xb3aca4;
const TAR = 0x4b4854;
const STEEL = 0xb9bec9;
const IRON = 0x33323e;
const DARK_PANE = 0x27304c;
const WARM_PANES = [0xffcf7a, 0xffe0a0, 0xffb862] as const;
const COOL_PANES = [0xd8ecff, 0xfff0c8, 0xbfe2ff] as const;
/** Walls go on below the ground, so that no gap shows on a slope. */
const SUNK = 1.2;

/** Sides of a building, as the turn that makes +z face that way. */
const FRONT = 0;
const BACK = PI;
const RIGHT = PI / 2;
const LEFT = -PI / 2;

interface Panes {
  turn: number;
  /** Distance from the middle of the building to the wall. */
  out: number;
  /** Width of the wall that has windows. */
  width: number;
  columns: number;
  /** Middle of the lowest row, the distance to the next, and how many there are. */
  from: number;
  step: number;
  rows: number;
  size: readonly [number, number];
  /** Share of windows with someone home. */
  lit: number;
  colors: readonly number[];
}

/** Rows of flat windows on one wall, as one piece. Two triangles each, because a city has thousands. */
function panes({ turn, out, width, columns, from, step, rows, size, lit, colors }: Panes, seed: number): Geo {
  const rng = createRng(seed);
  const positions: number[] = [];
  const normals: number[] = [];
  const tints: number[] = [];
  const looks: number[] = [];
  const c = new THREE.Color();
  const [w, h] = [size[0] / 2, size[1] / 2];
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const x = ((column + 0.5) / columns - 0.5) * width;
      const y = from + row * step;
      const on = rng.next() < lit;
      c.set(on ? colors[rng.int(0, colors.length - 1)]! : DARK_PANE);
      const { gloss, glow }: Finish = on ? LIT : GLASS;
      for (const [dx, dy] of [[-w, -h], [w, -h], [w, h], [-w, -h], [w, h], [-w, h]] as const) {
        positions.push(x + dx, y + dy, out + 0.04);
        normals.push(0, 0, 1);
        tints.push(c.r, c.g, c.b);
        looks.push(gloss, glow, 0);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(tints, 3));
  g.setAttribute('aLook', new THREE.Float32BufferAttribute(looks, 3));
  return g.applyMatrix4(new THREE.Matrix4().makeRotationY(turn));
}

/** The same windows on all four walls. */
const allAround = (halfX: number, halfZ: number, columns: readonly [number, number], rest: Omit<Panes, 'turn' | 'out' | 'width' | 'columns'>, seed: number): Geo[] =>
  [FRONT, RIGHT, BACK, LEFT].map((turn, i) => panes({ ...rest, turn, out: i % 2 ? halfX : halfZ, width: (i % 2 ? halfZ : halfX) * 2 - 1.2, columns: columns[i % 2]! }, seed + i));

const walls = (halfX: number, halfZ: number, height: number, color: number, finish: Finish = MATTE): Geo => board(halfX * 2, height + SUNK, halfZ * 2, color, at(0, (height - SUNK) / 2, 0), finish);
/** A thin ledge around the whole building. */
const ledge = (halfX: number, halfZ: number, y: number, color: number, out = 0.14, thick = 0.18): Geo => board((halfX + out) * 2, thick, (halfZ + out) * 2, color, at(0, y, 0));
/** A flat roof with a low wall around it. */
const flatRoof = (halfX: number, halfZ: number, y: number, rim: number, color = TAR): Geo[] => [
  board(halfX * 2 - 0.3, 0.06, halfZ * 2 - 0.3, color, at(0, y + 0.03, 0)),
  ...BOTH.flatMap((s) => [
    board(halfX * 2 + 0.2, 0.55, 0.28, rim, at(0, y + 0.2, s * (halfZ - 0.05))),
    board(0.28, 0.55, halfZ * 2 + 0.2, rim, at(s * (halfX - 0.05), y + 0.2, 0)),
  ]),
];
/** A cooling machine with a fan on top. */
const cooler = (x: number, y: number, z: number, size = 1): Geo[] => [
  block(1.5 * size, 0.85 * size, 1.2 * size, STEEL, at(x, y + 0.42 * size, z), SATIN),
  painted(new THREE.CylinderGeometry(0.42 * size, 0.42 * size, 0.08, 12), IRON, at(x, y + 0.88 * size, z)),
  ...[0, PI / 2].map((a) => board(0.78 * size, 0.04, 0.1, STEEL, at(x, y + 0.94 * size, z, 0, a))),
];
/** A wooden water tank on legs, as on every old roof. */
const waterTank = (x: number, y: number, z: number): Geo[] => [
  ...[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => bar([x + a! * 0.62, y, z + b! * 0.62], [x + a! * 0.55, y + 1.2, z + b! * 0.55], 0.07, IRON, MATTE, 0.07, 5)),
  painted(new THREE.CylinderGeometry(0.92, 0.98, 1.6, 14), 0x8a6244, at(x, y + 2, z)),
  ...[1.5, 2.45].map((h) => painted(new THREE.CylinderGeometry(1, 1, 0.08, 14), IRON, at(x, y + h, z))),
  painted(new THREE.ConeGeometry(1.1, 0.65, 14), 0x5f4a44, at(x, y + 3.1, z)),
];
/** The little house where the stairs come out. */
const stairHouse = (x: number, y: number, z: number, color: number): Geo[] => [
  block(1.9, 1.9, 2.2, color, at(x, y + 0.95, z)),
  block(2.1, 0.14, 2.4, STONE, at(x, y + 1.95, z)),
  block(0.8, 1.4, 0.08, IRON, at(x, y + 0.75, z + 1.12)),
  painted(ball(0.1, 6), 0xffe2a0, at(x, y + 1.65, z + 1.2), NEON),
];
/** A tube of neon along a row of points. */
const tube = (points: readonly Point[], color: number, r = 0.06): Geo[] => points.slice(1).map((p, i) => bar(points[i]!, p, r, color, NEON, r, 5));

/** Strokes of the letters we need, on a field that is 1 wide and 1.5 tall. */
const LETTERS: Record<string, readonly (readonly (readonly [number, number])[])[]> = {
  H: [[[0, 0], [0, 1.5]], [[1, 0], [1, 1.5]], [[0, 0.75], [1, 0.75]]],
  O: [[[0.2, 0], [0.8, 0], [1, 0.3], [1, 1.2], [0.8, 1.5], [0.2, 1.5], [0, 1.2], [0, 0.3], [0.2, 0]]],
  T: [[[0, 1.5], [1, 1.5]], [[0.5, 0], [0.5, 1.5]]],
  E: [[[1, 0], [0, 0], [0, 1.5], [1, 1.5]], [[0, 0.75], [0.8, 0.75]]],
  L: [[[0, 1.5], [0, 0], [1, 0]]],
  C: [[[1, 0.3], [0.8, 0], [0.2, 0], [0, 0.3], [0, 1.2], [0.2, 1.5], [0.8, 1.5], [1, 1.2]]],
  I: [[[0.5, 0], [0.5, 1.5]]],
  N: [[[0, 0], [0, 1.5], [1, 0], [1, 1.5]]],
  M: [[[0, 0], [0, 1.5], [0.5, 0.7], [1, 1.5], [1, 0]]],
  A: [[[0, 0], [0.5, 1.5], [1, 0]], [[0.2, 0.55], [0.8, 0.55]]],
  F: [[[0, 0], [0, 1.5], [1, 1.5]], [[0, 0.75], [0.8, 0.75]]],
};
/** A word in neon, facing +z, with its middle at x. */
function neonWord(word: string, x: number, y: number, z: number, size: number, color: number, down = false): Geo[] {
  const gap = 1.45;
  return [...word].flatMap((letter, i) => {
    const left = down ? x - size / 2 : x + (i - (word.length - 1) / 2) * gap * size - size / 2;
    const low = down ? y - i * 1.95 * size : y;
    return LETTERS[letter]!.flatMap((stroke) => tube(stroke.map(([u, v]) => [left + u * size, low + v * size, z] as const), color, 0.075 * Math.sqrt(size)));
  });
}

/** An old town house of three floors, with a stoop and a water tank. The door faces +z. */
export function brownstone(): Geo {
  const [x, z, h] = [5, 5.5, 8.1];
  const trim = 0xe2cdb0;
  return dusty(
    merged([
      walls(x, z, h, 0xb5684c),
      ledge(x, z, 0.5, 0x8d7a70, 0.08, 1),
      ledge(x, z, h - 0.05, trim, 0.3, 0.35),
      ledge(x, z, 2.95, trim, 0.06, 0.14),
      ...flatRoof(x, z, h, 0x9a5a44),
      ...[FRONT, BACK].map((turn, i) => panes({ turn, out: z, width: 8.6, columns: 4, from: 4.2, step: 2.5, rows: 2, size: [1.05, 1.55], lit: 0.45, colors: WARM_PANES }, 11 + i)),
      ...[RIGHT, LEFT].map((turn, i) => panes({ turn, out: x, width: 8, columns: 3, from: 4.2, step: 2.5, rows: 2, size: [0.9, 1.4], lit: 0.35, colors: WARM_PANES }, 15 + i)),
      panes({ turn: BACK, out: z, width: 8.6, columns: 3, from: 1.8, step: 2.5, rows: 1, size: [1.05, 1.3], lit: 0.4, colors: WARM_PANES }, 19),
      // Sills and heads of the windows in front.
      ...[4.2, 6.7].flatMap((y) => [-3.22, -1.07, 1.07, 3.22].flatMap((px) => [board(1.35, 0.14, 0.2, trim, at(px, y - 0.86, z + 0.06)), board(1.35, 0.2, 0.16, trim, at(px, y + 0.88, z + 0.05))])),
      ...[-3.4, -1.5].map((px) => panes({ turn: FRONT, out: z, width: 0.01, columns: 1, from: 1.8, step: 1, rows: 1, size: [1.3, 1.6], lit: 1, colors: WARM_PANES }, 23).translate(px, 0, 0)),
      // The door at the top of the stoop.
      block(1.5, 2.6, 0.16, trim, at(0.9, 1.75, z + 0.02)),
      block(1.05, 2.1, 0.2, 0x2f5d62, at(0.9, 1.55, z + 0.05), PAINT, 0.04),
      painted(ball(0.12, 8), 0xffe2a0, at(1.95, 2.3, z + 0.15), NEON),
      ...[0, 1, 2].map((i) => block(1.9, 0.5 - i * 0.16, 0.42, STONE, at(0.9, 0.25 - i * 0.08, z + 0.25 + i * 0.38))),
      // The fire escape.
      ...[3.2, 5.7].flatMap((y) => [
        board(3.4, 0.07, 0.95, IRON, at(-2.1, y, z + 0.5)),
        ...[0.35, 0.75].map((r) => board(3.4, 0.05, 0.05, IRON, at(-2.1, y + r, z + 0.95))),
        ...[-3.75, -2.1, -0.45].map((px) => board(0.05, 0.8, 0.05, IRON, at(px, y + 0.4, z + 0.95))),
      ]),
      bar([-3.4, 3.25, z + 0.6], [-1.2, 5.7, z + 0.6], 0.06, IRON, MATTE, 0.06, 5),
      ...waterTank(-2.6, h, -2.6),
      ...stairHouse(2.8, h, -2.4, 0xa05c46),
      block(0.8, 1.5, 0.8, 0x8f5040, at(3.8, h + 0.7, 3.4)),
      ...[[0, 1.4], [1.1, 2.2]].map(([px, pz]) => painted(new THREE.CylinderGeometry(0.14, 0.14, 0.7, 8), STEEL, at(px!, h + 0.35, pz!), SATIN)),
    ]),
    0,
    1.4,
    0.35,
  );
}

/** A shop that is open late, with a flat above it. The door faces +z. */
export function cornerShop(): Geo {
  const [x, z, h] = [6, 5.5, 5.3];
  const [pink, cyan] = [0xff4f9a, 0x4fe8ff];
  return dusty(
    merged([
      walls(x, z, h, 0xd8c3a2),
      ledge(x, z, h - 0.02, 0x7a6a78, 0.2, 0.26),
      ...flatRoof(x, z, h, 0xbda88a, 0x565260),
      // Shop windows with a door in the middle.
      board(11.4, 2.5, 0.12, 0x3d3a4a, at(0, 1.35, z + 0.02)),
      ...[-3.4, 3.4].flatMap((px) => [
        painted(new THREE.BoxGeometry(3.8, 1.7, 0.1), 0xffe6b0, at(px, 1.5, z + 0.08), LIT),
        ...[-0.95, 0.95].map((d) => board(0.08, 1.7, 0.14, 0x3d3a4a, at(px + d, 1.5, z + 0.1))),
        ...[-1.3, -0.5, 0.4, 1.2].map((d, i) => block(0.5, 0.35 + (i % 3) * 0.16, 0.1, [0xe0564a, 0x4f9a6a, 0xf0b040, 0x5f7fd0][i]!, at(px + d, 0.9, z + 0.12))),
      ]),
      painted(new THREE.BoxGeometry(1.2, 2.1, 0.12), 0xfff0c8, at(0, 1.2, z + 0.07), LIT),
      board(0.06, 2.1, 0.16, 0x3d3a4a, at(0, 1.2, z + 0.08)),
      ...Array.from({ length: 15 }, (_, i) => board(0.76, 0.06, 1.2, i % 2 ? 0xfaf4e8 : 0x2f8f86, at(-5.32 + i * 0.76, 2.75, z + 0.55, 0.32))),
      // Neon: an endless cup of coffee.
      board(5.6, 1.5, 0.14, 0x2a2638, at(0, 4.05, z + 0.06)),
      ...tube([[-2.7, 3.4, z + 0.2], [2.7, 3.4, z + 0.2], [2.7, 4.7, z + 0.2], [-2.7, 4.7, z + 0.2], [-2.7, 3.4, z + 0.2]], pink, 0.05),
      ...neonWord('CAFE', 0.55, 3.7, z + 0.22, 0.52, cyan),
      ...tube([[-2.2, 4.3, z + 0.22], [-2.1, 3.75, z + 0.22], [-1.6, 3.75, z + 0.22], [-1.5, 4.3, z + 0.22], [-2.2, 4.3, z + 0.22]], 0xffd23c, 0.045),
      ...[-4.4, 4.4].map((px) => panes({ turn: FRONT, out: z, width: 0.01, columns: 1, from: 4.1, step: 1, rows: 1, size: [1.5, 1.2], lit: 1, colors: WARM_PANES }, 31).translate(px, 0, 0)),
      ...[RIGHT, LEFT].map((turn, i) => panes({ turn, out: x, width: 9, columns: 3, from: 4, step: 1, rows: 1, size: [1.2, 1.2], lit: 0.5, colors: WARM_PANES }, 33 + i)),
      panes({ turn: BACK, out: z, width: 10, columns: 4, from: 4, step: 1, rows: 1, size: [1.2, 1.2], lit: 0.4, colors: WARM_PANES }, 36),
      block(1.1, 2.1, 0.12, 0x5a5564, at(-3, 1.05, -z - 0.02)),
      ...cooler(-3.4, h, -2.6, 1.2),
      ...cooler(-0.9, h, -2.8),
      ...stairHouse(3.6, h, -2.6, 0xcdb898),
      hose([[2, h, 1], [2, h + 0.9, 1], [2.5, h + 1.1, 1], [2.8, h + 0.9, 1]], 0.16, STEEL, SATIN),
      // A couple of deck chairs: the flat upstairs has the best view.
      ...[-3.6, -2.2].flatMap((px, i) => [board(0.7, 0.07, 1.1, [0xe0564a, 0xf0b040][i]!, at(px, h + 0.4, 1.8)), board(0.7, 0.07, 0.9, [0xe0564a, 0xf0b040][i]!, at(px, h + 0.75, 1.05, -0.95))]),
    ]),
    0,
    1.2,
    0.35,
  );
}

/** A warehouse with loading doors. Someone left the light on under the skylights. */
export function warehouse(): Geo {
  const [x, z, h] = [7.5, 6, 6.1];
  const wall = 0x8fa0a6;
  return dusty(
    merged([
      walls(x, z, h, wall),
      // Corrugated walls.
      ...BOTH.flatMap((s) => [
        ...Array.from({ length: 14 }, (_, i) => board(0.16, 5.6, 0.1, 0x7f9096, at(-6.9 + i * 1.06, 3, s * z))),
        ...Array.from({ length: 11 }, (_, i) => board(0.1, 5.6, 0.16, 0x7f9096, at(s * x, 3, -5.4 + i * 1.08))),
      ]),
      ledge(x, z, h, 0xc45a3c, 0.1, 0.4),
      ...flatRoof(x, z, h, wall, 0x626470),
      // Two roller doors over a ramp, and a small one for people.
      ...[-4.4, 4.4].flatMap((px) => [
        block(4.2, 4, 0.14, 0xe8b23c, at(px, 2.1, z + 0.02), MATTE, 0.04),
        ...Array.from({ length: 7 }, (_, i) => board(3.7, 0.46, 0.12, i % 2 ? 0x5b6474 : 0x667082, at(px, 0.45 + i * 0.5, z + 0.1))),
        painted(new THREE.ConeGeometry(0.34, 0.26, 12, 1), IRON, at(px, 4.75, z + 0.65)),
        bar([px, 4.95, z], [px, 4.9, z + 0.65], 0.04, IRON),
        painted(ball(0.17, 8), 0xffe2a0, at(px, 4.64, z + 0.65), NEON),
      ]),
      block(1.2, 2.3, 0.14, 0x3f5f78, at(0, 1.2, z + 0.06), PAINT),
      painted(new THREE.BoxGeometry(1.2, 0.35, 0.16), 0x8dffb0, at(0, 2.75, z + 0.06), LIT),
      ...[RIGHT, LEFT].map((turn, i) => panes({ turn, out: x + 0.06, width: 9.5, columns: 5, from: 4.7, step: 1, rows: 1, size: [1.2, 0.8], lit: 0.4, colors: COOL_PANES }, 41 + i)),
      panes({ turn: BACK, out: z + 0.06, width: 13, columns: 6, from: 4.7, step: 1, rows: 1, size: [1.3, 0.8], lit: 0.4, colors: COOL_PANES }, 44),
      // Skylights.
      ...[-4.6, -1.5, 1.6].flatMap((px, i) => [
        block(2, 0.4, 5, 0x50535f, at(px, h + 0.2, 0.6)),
        painted(new THREE.BoxGeometry(1.7, 0.12, 4.7), i === 1 ? 0xffe0a0 : DARK_PANE, at(px, h + 0.42, 0.6), i === 1 ? LIT : GLASS),
        ...[-1.2, 0, 1.2].map((d) => board(1.8, 0.06, 0.1, 0x50535f, at(px, h + 0.5, 0.6 + d))),
      ]),
      ...[-3, 0, 3].flatMap((pz) => [painted(new THREE.CylinderGeometry(0.4, 0.45, 0.7, 12), STEEL, at(5.4, h + 0.4, pz), SATIN), painted(ball(0.55, 12), STEEL, at(5.4, h + 0.9, pz, 0, 0, 0, 1, 0.65, 1), SATIN)]),
      ...cooler(-5.5, h, -3.9),
    ]),
    0,
    1.4,
    0.45,
  );
}

/** A movie theater with a lit canopy over the sidewalk. They are showing something with aliens. */
export function cinema(): Geo {
  const [x, z, h] = [7, 6, 7.6];
  const [red, gold] = [0x8f2f48, 0xffd166];
  const bulbs = (from: number, to: number, y: number, pz: number): Geo[] => Array.from({ length: 12 }, (_, i) => painted(ball(0.09, 5), 0xfff0b8, at(from + ((to - from) * i) / 11, y, pz), NEON));
  return dusty(
    merged([
      walls(x, z, h, 0x6d4a64),
      ledge(x, z, 0.4, 0x3d3348, 0.06, 0.9),
      ledge(x, z, h, gold, 0.12, 0.2),
      ...flatRoof(x, z, h, 0x5c3f58, 0x4d4758),
      // A stepped front.
      ...[[9.6, 1.1], [6.4, 1.9], [3.2, 2.6]].map(([w, up]) => block(w!, up!, 0.8, red, at(0, h + up! / 2, z - 0.35))),
      ...BOTH.flatMap((s) => [1.8, 3.4, 5].map((px) => painted(new THREE.BoxGeometry(0.16, 4, 0.12), gold, at(s * px, 5.6, z + 0.06), LIT))),
      // The canopy.
      block(9, 1.1, 2, red, at(0, 3.25, z + 1), SATIN),
      painted(new THREE.BoxGeometry(8.4, 0.8, 0.1), 0xfff6dc, at(0, 3.25, z + 2), LIT),
      ...BOTH.map((s) => painted(new THREE.BoxGeometry(0.1, 0.8, 1.7), 0xfff6dc, at(s * 4.5, 3.25, z + 1), LIT)),
      // Tonight: a flying saucer.
      painted(ball(0.62, 12), 0x3a3548, at(-2.6, 3.2, z + 2.06, 0, 0, 0, 1, 0.28, 0.1)),
      painted(ball(0.28, 10), 0x2fae6a, at(-2.6, 3.38, z + 2.06, 0, 0, 0, 1, 0.8, 0.2)),
      ...[0.2, 1.1, 2, 2.9].map((px, i) => board(0.7, 0.12 + (i % 2) * 0.08, 0.04, 0x3a3548, at(px - 0.6, 3.4, z + 2.07))),
      ...[0.5, 1.5, 2.5].map((px) => board(0.75, 0.12, 0.04, 0x3a3548, at(px - 0.5, 3.05, z + 2.07))),
      ...bulbs(-4.4, 4.4, 3.9, z + 2.02),
      ...bulbs(-4.4, 4.4, 2.64, z + 2.02),
      ...neonWord('CINEMA', 0, h + 0.15, z + 0.14, 0.62, 0x4fe8ff),
      // Doors and posters.
      painted(new THREE.BoxGeometry(4.6, 2.2, 0.1), 0xffd890, at(0, 1.3, z + 0.04), LIT),
      ...[-2.3, -1.15, 0, 1.15, 2.3].map((px) => board(0.12, 2.2, 0.16, gold, at(px, 1.3, z + 0.06))),
      ...BOTH.flatMap((s) => [block(1.7, 2.3, 0.12, gold, at(s * 4.7, 1.6, z + 0.04)), painted(new THREE.BoxGeometry(1.4, 2, 0.14), s > 0 ? 0x5fc7b8 : 0xf08a5a, at(s * 4.7, 1.6, z + 0.06), { gloss: 0, glow: 0.4 })]),
      ...[RIGHT, LEFT].map((turn, i) => panes({ turn, out: x, width: 8, columns: 2, from: 5.4, step: 1, rows: 1, size: [1.2, 1.6], lit: 0.5, colors: WARM_PANES }, 51 + i)),
      ...cooler(-4.2, h, -3.2, 1.3),
      ...cooler(-1.4, h, -3.4, 1.1),
      ...stairHouse(4.4, h, -2.8, 0x6d4a64),
    ]),
    0,
    1.2,
    0.3,
  );
}

/** Six floors of flats with balconies. */
export function apartments(): Geo {
  const [x, z, h] = [7, 6, 16.7];
  const wall = 0xd9bfa4;
  const rows = { from: 4.6, step: 2.65, rows: 5 };
  return dusty(
    merged([
      walls(x, z, h, wall),
      ledge(x, z, 1.4, 0x8a6a5c, 0.06, 2.9),
      ...Array.from({ length: 5 }, (_, i) => ledge(x, z, 3.05 + i * 2.65, 0xb99a80, 0.07, 0.16)),
      ledge(x, z, h, 0x8a6a5c, 0.24, 0.34),
      ...flatRoof(x, z, h, 0xb99a80),
      ...allAround(x, z, [6, 4], { ...rows, size: [1.15, 1.45], lit: 0.42, colors: WARM_PANES }, 61),
      // Balconies.
      ...Array.from({ length: 5 }, (_, i) => 3.65 + i * 2.65).flatMap((y, i) =>
        [-4.25, 4.25].flatMap((px, k) => [
          board(3.6, 0.12, 1.1, 0x8a6a5c, at(px, y, z + 0.5)),
          board(3.6, 0.55, 0.06, [0xc96a4a, 0x4f8f8a, 0xd9a23c][(i + k) % 3]!, at(px, y + 0.4, z + 1.02)),
          ...BOTH.map((s) => board(0.06, 0.6, 1.05, IRON, at(px + s * 1.77, y + 0.35, z + 0.5))),
        ]),
      ),
      // The entrance.
      block(3.2, 0.25, 1.5, 0x8a6a5c, at(0, 2.85, z + 0.7)),
      painted(new THREE.BoxGeometry(2.4, 2.2, 0.1), 0xffdc98, at(0, 1.25, z + 0.1), LIT),
      ...[-1.2, 0, 1.2].map((px) => board(0.12, 2.3, 0.18, 0x4a3f48, at(px, 1.25, z + 0.12))),
      ...waterTank(-4, h, -2.6),
      ...stairHouse(0.4, h, -3, wall),
      ...cooler(4.4, h, -3),
      // Laundry.
      ...[2.2, 5.8].map((px) => bar([px, h, 1.6], [px, h + 1.7, 1.6], 0.05, IRON)),
      bar([2.2, h + 1.6, 1.6], [5.8, h + 1.6, 1.6], 0.02, STEEL),
      ...[2.7, 3.5, 4.3, 5.2].map((px, i) => board(0.55, 0.8, 0.04, [0xf4efe6, 0xe0707a, 0x7fb0d8, 0xf4efe6][i]!, at(px, h + 1.2, 1.6))),
    ]),
    0,
    1.4,
    0.3,
  );
}

/** A hotel with its name on the roof. */
export function hotel(): Geo {
  const [x, z, h] = [7.5, 6, 19.6];
  const wall = 0x9a5d62;
  return dusty(
    merged([
      walls(x, z, h, wall),
      ledge(x, z, 1.6, 0xd9c3a6, 0.08, 3.3),
      ledge(x, z, 3.4, 0xf0dcbc, 0.2, 0.24),
      ledge(x, z, h - 1.5, 0xd9c3a6, 0.12, 0.2),
      ledge(x, z, h, 0xf0dcbc, 0.32, 0.4),
      ...flatRoof(x, z, h, 0xd9c3a6),
      ...allAround(x, z, [7, 5], { from: 5.1, step: 2.5, rows: 6, size: [1.05, 1.6], lit: 0.5, colors: WARM_PANES }, 71),
      ...BOTH.flatMap((a) => BOTH.map((b) => board(0.7, h - 3.6, 0.7, 0xd9c3a6, at(a * (x - 0.2), 3.4 + (h - 3.6) / 2, b * (z - 0.2))))),
      // The entrance, with a canopy and a red carpet.
      block(5, 0.5, 2.1, 0x7a2638, at(0, 3.1, z + 1), SATIN),
      painted(new THREE.BoxGeometry(5.05, 0.12, 2.15), 0xffe2a0, at(0, 2.88, z + 1), NEON),
      ...BOTH.map((s) => bar([s * 2.2, 0, z + 1.85], [s * 2.2, 3, z + 1.85], 0.09, 0xe8c24a, CHROME)),
      painted(new THREE.BoxGeometry(4.4, 2.3, 0.1), 0xffdc98, at(0, 1.3, z + 0.12), LIT),
      ...[-2.2, -0.75, 0.75, 2.2].map((px) => board(0.14, 2.4, 0.2, 0xe8c24a, at(px, 1.3, z + 0.14), CHROME)),
      board(1.9, 0.05, 2.3, 0xa32c3c, at(0, 0.06, z + 1.2)),
      ...[-5.2, 5.2].map((px) => painted(new THREE.BoxGeometry(2.6, 1.8, 0.1), 0xffe6b0, at(px, 1.6, z + 0.12), LIT)),
      // The sign on the roof, held up by a frame.
      ...[-5, -2.5, 0, 2.5, 5].flatMap((px) => [bar([px, h, 2.6], [px, h + 4, 2.6], 0.07, IRON), bar([px, h, 0.6], [px, h + 3.4, 2.6], 0.05, IRON)]),
      ...[0.9, 3.9].map((y) => bar([-5.4, h + y, 2.6], [5.4, h + y, 2.6], 0.06, IRON)),
      // Readable from both sides, with a board in between.
      board(11, 2.9, 0.1, 0x2a2638, at(0, h + 2.4, 2.6)),
      ...[0, PI].flatMap((turn) => neonWord('HOTEL', 0, h + 1.25, 0.14, 1.5, 0xff5a5f).map((g) => g.applyMatrix4(at(0, 0, 2.6, 0, turn)))),
      ...waterTank(-4.6, h, -3),
      ...stairHouse(1, h, -3.2, wall),
      ...cooler(4.6, h, -3, 1.2),
    ]),
    0,
    1.4,
    0.3,
  );
}

/** Offices: somebody always works late. There is a landing spot on the roof, but not for us. */
export function officeTower(): Geo {
  const [x, z, h] = [6.5, 6, 23.6];
  const wall = 0xaab0c4;
  return dusty(
    merged([
      walls(x, z, h, wall),
      ledge(x, z, 1.7, 0x5a6078, 0.06, 3.5),
      ...allAround(x, z, [8, 7], { from: 4.9, step: 2.45, rows: 8, size: [1.22, 1.35], lit: 0.38, colors: COOL_PANES }, 81),
      ...Array.from({ length: 9 }, (_, i) => ledge(x, z, 3.6 + i * 2.45, 0x8f96ae, 0.1, 0.28)),
      ...BOTH.flatMap((a) => BOTH.map((b) => board(0.8, h, 0.8, 0x8f96ae, at(a * (x - 0.25), h / 2, b * (z - 0.25))))),
      ...flatRoof(x, z, h, 0x8f96ae, 0x50535f),
      painted(new THREE.BoxGeometry(5, 2.4, 0.1), 0xe8f2ff, at(0, 1.35, z + 0.1), LIT),
      ...[-2.5, -0.85, 0.85, 2.5].map((px) => board(0.12, 2.5, 0.18, 0x3f4458, at(px, 1.35, z + 0.12))),
      block(5.6, 0.24, 1.6, 0x3f4458, at(0, 2.8, z + 0.8), SATIN),
      painted(new THREE.CylinderGeometry(3.3, 3.3, 0.1, 28), 0x3d4150, at(1.8, h + 0.1, 1.4)),
      painted(new THREE.TorusGeometry(2.9, 0.1, 5, 32), 0xffd23c, at(1.8, h + 0.17, 1.4, PI / 2), { gloss: 0, glow: 0.4 }),
      ...BOTH.map((s) => board(0.35, 0.05, 2.4, 0xf4f4fa, at(1.8 + s * 0.8, h + 0.18, 1.4), { gloss: 0, glow: 0.4 })),
      board(1.4, 0.05, 0.35, 0xf4f4fa, at(1.8, h + 0.18, 1.4), { gloss: 0, glow: 0.4 }),
      ...BOTH.flatMap((a) => BOTH.map((b) => painted(ball(0.14, 6), 0xff5a4a, at(a * (x - 0.1), h + 0.6, b * (z - 0.1)), NEON))),
      ...stairHouse(-4.6, h, -3.6, wall),
      ...cooler(-4.4, h, 0.4, 1.3),
      ...cooler(-1.6, h, -4, 1.2),
    ]),
    0,
    1.4,
    0.25,
  );
}

/** The tallest one, all glass, with a crown of light. */
export function glassTower(): Geo {
  const [x, z, h] = [6, 6, 26.6];
  const glass = 0x3f6f96;
  const crown = 0x6fe0ff;
  const cut = 1.3;
  const outline = (w: number, y: number): Point[] => ([[-w + cut, -w], [w - cut, -w], [w, -w + cut], [w, w - cut], [w - cut, w], [-w + cut, w], [-w, w - cut], [-w, -w + cut], [-w + cut, -w]] as const).map(([a, b]) => [a, y, b]);
  const shell = (w: number, from: number, to: number, color: number, finish: Finish): Geo => {
    const shape = new THREE.Shape(outline(w, 0).map(([a, , b]) => new THREE.Vector2(a, -b)));
    return painted(new THREE.ExtrudeGeometry(shape, { depth: to - from, bevelEnabled: false }).rotateX(-PI / 2).translate(0, from, 0), color, undefined, finish);
  };
  const floors = { from: 4.8, step: 2.2, rows: 10, size: [1.35, 1.7], lit: 0.34, colors: COOL_PANES } as const;
  return dusty(
    merged([
      shell(x, -SUNK, h, glass, SATIN),
      ...[FRONT, RIGHT, BACK, LEFT].map((turn, i) => panes({ ...floors, turn, out: x, width: 9, columns: 6 }, 91 + i)),
      ...Array.from({ length: 10 }, (_, i) => shell(x + 0.07, 3.6 + i * 2.2, 3.72 + i * 2.2, 0xbfd4e6, SATIN)),
      shell(x + 0.1, -SUNK, 0.6, 0x4a5064, MATTE),
      // The lobby.
      painted(new THREE.BoxGeometry(7, 2.7, 0.12), 0xf4f8ff, at(0, 1.65, z), LIT),
      ...[-3.4, -1.7, 0, 1.7, 3.4].map((px) => board(0.12, 2.8, 0.2, 0x4a5064, at(px, 1.65, z + 0.02))),
      block(4.4, 0.2, 1.5, 0xbfd4e6, at(0, 3.1, z + 0.8), SATIN),
      // The top.
      shell(x + 0.15, h - 0.2, h + 0.5, 0xbfd4e6, SATIN),
      shell(x - 0.5, h + 0.45, h + 0.55, 0x3d4658, MATTE),
      shell(3.2, h + 0.5, h + 1.8, 0x5f7f9a, SATIN),
      shell(3.35, h + 1.7, h + 1.9, 0xbfd4e6, SATIN),
      ...tube(outline(x + 0.2, h + 0.55), crown, 0.1),
      ...tube(outline(3.4, h + 1.95), crown, 0.07),
      bar([0, h + 1.8, 0], [0, h + 7, 0], 0.14, STEEL, SATIN, 0.04, 6),
      painted(ball(0.2, 8), 0xff5a4a, at(0, h + 7, 0), NEON),
    ]),
    0,
    1.2,
    0.2,
  );
}

/** Lights on a pole, with an arm over the street, +z. */
export const trafficLight = (): Geo =>
  merged([
    painted(loft([{ at: 0, w: 0.22, d: 0.22 }, { at: 0.35, w: 0.16, d: 0.16 }, { at: 0.45, w: 0.1, d: 0.1 }], { sides: 8 }), IRON),
    bar([0, 0.4, 0], [0, 5.1, 0], 0.09, IRON, SATIN, 0.07, 7),
    bar([0, 4.9, 0], [0, 5.1, 3], 0.06, IRON, SATIN, 0.05, 6),
    ...[[0, 3.3, 0.22], [0, 4.4, 2.9]].flatMap(([x, y, z]) => [
      block(0.46, 1.25, 0.34, 0xe0a832, at(x!, y!, z!), SATIN),
      ...[0xff4a3c, 0xffb52e, 0x46f08a].flatMap((color, i) => BOTH.map((s) => painted(ball(0.14, 8), i === 2 ? color : new THREE.Color(color).multiplyScalar(0.35).getHex(), at(x!, y! + 0.38 - i * 0.38, z! + s * 0.17, 0, 0, 0, 1, 1, 0.5), i === 2 ? NEON : MATTE))),
    ]),
  ]);

export const hydrant = (): Geo =>
  merged([
    painted(loft([{ at: 0, w: 0.26, d: 0.26 }, { at: 0.08, w: 0.26, d: 0.26 }, { at: 0.1, w: 0.18, d: 0.18 }, { at: 0.55, w: 0.18, d: 0.18 }, { at: 0.58, w: 0.23, d: 0.23 }, { at: 0.66, w: 0.22, d: 0.22 }, { at: 0.82, w: 0.1, d: 0.1 }, { at: 0.9, w: 0.06, d: 0.06 }], { sides: 12 }), 0xd8402f, undefined, PAINT),
    bar([-0.3, 0.42, 0], [0.3, 0.42, 0], 0.09, 0xd8402f, PAINT),
    bar([0, 0.4, 0], [0, 0.4, 0.28], 0.11, 0xe8c24a, SATIN),
  ]);

/** Looks toward +z. */
export const bench = (): Geo =>
  merged([
    ...BOTH.flatMap((s) => [board(0.08, 0.45, 0.5, IRON, at(s * 0.8, 0.22, 0)), board(0.08, 0.6, 0.07, IRON, at(s * 0.8, 0.7, -0.25, -0.15))]),
    ...[-0.14, 0.04, 0.22].map((z) => block(2, 0.06, 0.14, 0xa06a42, at(0, 0.48, z))),
    ...[0.68, 0.88].map((y) => block(2, 0.14, 0.06, 0xa06a42, at(0, y, -0.24 - (y - 0.5) * 0.15))),
  ]);

/** Hot dogs, under a striped umbrella. */
export const foodCart = (): Geo =>
  merged([
    block(2, 0.85, 1.05, 0xd8e0e8, at(0, 0.85, 0), SATIN, 0.08),
    block(2.02, 0.3, 1.07, 0xd8402f, at(0, 0.75, 0), PAINT),
    block(2.1, 0.08, 1.15, STEEL, at(0, 1.3, 0), CHROME),
    ...BOTH.map((s) => painted(new THREE.CylinderGeometry(0.32, 0.32, 0.1, 14), 0x2a2630, at(s * 0.7, 0.34, 0.55, PI / 2))),
    bar([0.1, 1.3, 0], [0.1, 2.75, 0], 0.04, STEEL, CHROME),
    ...Array.from({ length: 8 }, (_, i) => painted(new THREE.ConeGeometry(1.35, 0.55, 3, 1, false, (i / 8) * PI * 2, PI / 4), i % 2 ? 0xfaf4e8 : 0xe04a3a, at(0.1, 2.75, 0))),
    painted(ball(0.12, 8), 0xffe2a0, at(0.1, 2.3, 0.1), NEON),
    ...[-0.6, -0.35].map((x, i) => painted(new THREE.CylinderGeometry(0.08, 0.1, 0.32, 8), i ? 0xf0c030 : 0xd8402f, at(x, 1.5, 0.3))),
    ...[0.3, 0.5, 0.7].map((x) => bar([x, 1.38, -0.2], [x, 1.38, 0.3], 0.07, 0xc9703c)),
  ]);

/** Fits in a box of half-size 1. */
export const dumpster = (): Geo =>
  merged([
    block(1.96, 1.35, 1.6, 0x3f7f5f, at(0, -0.2, 0), SATIN, 0.06),
    ...[-0.75, -0.25, 0.25, 0.75].flatMap((x) => BOTH.map((s) => board(0.1, 1.2, 0.08, 0x35694f, at(x, -0.2, s * 0.82)))),
    ...BOTH.map((s) => block(0.95, 0.1, 1.74, 0x2a2f38, at(s * 0.49, 0.62, 0, 0.1), SATIN, 0.04)),
    block(0.6, 0.3, 0.5, 0x23242e, at(-0.35, 0.72, 0.35)),
    ...BOTH.flatMap((a) => BOTH.map((b) => painted(roundBox(0.14, 0.2, 0.2, 0.04), 0x17131c, at(a * 0.8, -0.9, b * 0.6)))),
  ]);
