import * as THREE from 'three';
import { createRng } from '../../core/rng';
import { at, dusty, merged, painted } from '../geometry';
import { CHROME, LIT, MATTE, NEON, PAINT, SATIN, type Finish } from '../modelMaterial';
import { ball, bar, hose, loft, roundBox, type Point } from './shapes';

type Geo = THREE.BufferGeometry;

const STEEL = 0xd4d8e0;
const RED = 0xe0485a;
const TEAL = 0x4ecdc4;
const CREAM = 0xf6ead2;
const WARM = 0xffcf7a;
const WOOD = 0x7a4e2e;
const RUBBER = 0x221c28;
const CHARRED = 0x3a3138;
const SHADE = 0x33203a;

const box = (w: number, h: number, d: number, color: number, place: THREE.Matrix4, finish: Finish = MATTE, r = 0.06): Geo =>
  painted(roundBox(w, h, d, r), color, place, finish);

const { PI, sin, cos, abs } = Math;
const BOTH = [-1, 1] as const;
/** How far a direction is from the door, which faces -z. */
const fromDoor = (x: number, z: number): number => PI - abs(Math.atan2(x, z));

/** A dome tent with bent poles. White, so that each one can be tinted. */
export function tent(): Geo {
  const arch = (a: number): Point[] =>
    Array.from({ length: 9 }, (_, i) => {
      const t = (i / 8) * PI;
      return [cos(t) * cos(a) * 1.83, sin(t) ** 0.85 * 1.93 + 0.02, cos(t) * sin(a) * 1.83];
    });
  const width = (t: number): number => 1.78 * (1 - t ** 2.3) ** 0.55 + 0.02;
  return dusty(
    merged([
      painted(
        loft([0, 0.12, 0.3, 0.5, 0.7, 0.9, 1].map((t) => ({ at: t * 1.9, w: width(t), d: width(t) })), {
          sides: 32,
          smooth: 1,
          crease: 1.2,
          // The cloth sags between the poles.
          ripple: (a, t) => 1 - 0.13 * (0.5 + 0.5 * cos(4 * a)) * (1 - t * 0.4),
        }),
        (x, y, z) => {
          const off = fromDoor(x, z);
          if (off < 0.42 - y * 0.2 && y < 1.15) return SHADE;
          if (off < 0.6 - y * 0.18 && y < 1.3) return 0xd8d2cc;
          return y > 1.25 ? 0xfff4e0 : 0xf2f2f2;
        },
      ),
      ...[PI / 4, (3 * PI) / 4].map((a) => hose(arch(a), 0.035, 0x5a5560, SATIN, 18)),
      // Ropes.
      ...[0, 1, 2, 3].map((i) => {
        const a = PI / 4 + (i * PI) / 2;
        return bar([cos(a) * 1.55, 1.1, sin(a) * 1.55], [cos(a) * 2.35, 0.02, sin(a) * 2.35], 0.015, 0xe8e0d0);
      }),
      bar([0.66, 0.1, -1.6], [0.36, 1.1, -1.36], 0.07, 0xd8d2cc), // the flap, rolled to the side
    ]),
    0,
    0.5,
    0.6,
  );
}

/** Striped canvas over long poles. */
export function tepee(): Geo {
  const radius = (y: number): number => 1.85 * (1 - y / 3.9) + 0.05;
  const around = (i: number): number => ((i + 0.5) / 8) * PI * 2;
  const canvas = 0xf3e3c3;
  return dusty(
    merged([
      painted(
        loft([0.02, 0.5, 0.95, 1.1, 1.35, 1.5, 2.1, 2.25, 2.5, 2.65, 3.1, 3.55].map((y) => ({ at: y, w: radius(y), d: radius(y) })), {
          sides: 32,
          crease: 1,
          ripple: (a, t) => 1 - 0.07 * (0.5 + 0.5 * cos(8 * a)) * (1 - t * 0.6),
        }),
        (x, y, z) => {
          if (y < 1.5 && fromDoor(x, z) < 0.36 - y * 0.12) return SHADE;
          const tooth = Math.floor((Math.atan2(x, z) / (PI * 2)) * 32) % 2 === 0;
          if ((y > 0.95 && y < 1.1) || (y > 1.35 && y < 1.5)) return 0x9b6bff;
          if (y > 1.1 && y < 1.35) return tooth ? 0xffa52e : canvas;
          if ((y > 2.1 && y < 2.25) || (y > 2.5 && y < 2.65)) return 0xff5fa2;
          if (y > 2.25 && y < 2.5) return tooth ? TEAL : canvas;
          return canvas;
        },
      ),
      ...Array.from({ length: 8 }, (_, i) => {
        const [c, s] = [cos(around(i)), sin(around(i))];
        return bar([c * 1.8, 0.02, s * 1.8], [-c * 0.36, 4.5 + sin(i * 5) * 0.2, -s * 0.36], 0.045, WOOD, MATTE, 0.03, 5);
      }),
      ...[1.75, 2, 2.75, 3].map((y) => bar([-0.12, y, -radius(y) - 0.01], [0.12, y, -radius(y) - 0.01], 0.02, WOOD)), // pins
      ...[0, 2, 5].map((i) => {
        const [c, s] = [cos(around(i)), sin(around(i))];
        return bar([-c * 0.34, 4.4, -s * 0.34], [-c * 0.6, 4, -s * 0.6], 0.03, [0xff5fa2, TEAL, 0xffe14d][i % 3]!, MATTE, 0.01); // ribbons
      }),
    ]),
    0,
    0.6,
    0.7,
  );
}

/** Letters as strokes on a grid, 2 wide and 4 high. */
const LETTERS: Readonly<Record<string, readonly (readonly (readonly [number, number])[])[]>> = {
  D: [[[0, 0], [0, 4], [1.2, 4], [2, 3], [2, 1], [1.2, 0], [0, 0]]],
  I: [[[1, 0], [1, 4]]],
  N: [[[0, 0], [0, 4], [2, 0], [2, 4]]],
  E: [[[2, 0], [0, 0], [0, 4], [2, 4]], [[0, 2], [1.6, 2]]],
  R: [[[0, 0], [0, 4], [1.5, 4], [2, 3.4], [2, 2.6], [1.5, 2], [0, 2]], [[1, 2], [2, 0]]],
};

function neonText(text: string, size: number, color: number, place: THREE.Matrix4): Geo[] {
  return [...text].flatMap((letter, i) => {
    const x = (i - (text.length - 1) / 2) * 2.9 * size - size;
    return (LETTERS[letter] ?? []).flatMap((stroke) =>
      stroke.slice(1).map((to, k) => {
        const from = stroke[k]!;
        return bar([x + from[0] * size, from[1] * size, 0], [x + to[0] * size, to[1] * size, 0], size * 0.3, color, NEON, size * 0.3, 6).applyMatrix4(place);
      }),
    );
  });
}

/** A rounded, chrome diner with neon lights. The door faces +z. */
export function diner(): Geo {
  const shape = { sides: 28, square: 7, crease: 0.5 };
  const slab = (y: number, h: number, grow: number, color: number, finish: Finish): Geo =>
    painted(loft([{ at: y, w: 4.85 + grow, d: 2.65 + grow }, { at: y + h, w: 4.85 + grow, d: 2.65 + grow }], shape), color, undefined, finish);
  const windows = (xs: number[], z: number): Geo[] =>
    xs.flatMap((x) => [
      box(1.36, 1.1, 0.1, STEEL, at(x, 1.75, z), CHROME, 0.1),
      box(1.2, 0.94, 0.14, WARM, at(x, 1.75, z), LIT, 0.08),
      box(1.18, 0.2, 0.17, RED, at(x, 2.1, z), MATTE, 0.04), // curtain
      box(0.5, 0.28, 0.16, 0xa8453a, at(x - 0.28, 1.43, z), MATTE, 0.05), // the back of a booth
    ]);
  return dusty(
    merged([
      slab(0, 0.3, 0.12, 0x8d8794, MATTE),
      slab(0.3, 2.6, 0, 0xe9e5ee, SATIN),
      // Steel ribs below the windows, and red bands.
      ...[0.36, 0.54, 0.72, 0.9].map((y) => slab(y, 0.11, 0.06, STEEL, CHROME)),
      slab(1.06, 0.08, 0.08, RED, PAINT),
      slab(2.42, 0.2, 0.07, RED, PAINT),
      ...windows([-3.85, -2.35, 2.35, 3.85], 2.66),
      ...windows([-3.4, -1.7, 1.7, 3.4], -2.66),
      ...BOTH.flatMap((s) => [
        box(0.14, 0.94, 2.4, WARM, at(s * 4.84, 1.75, 0), LIT, 0.08),
        ...[-0.6, 0.6].map((z) => box(0.18, 1, 0.07, STEEL, at(s * 4.84, 1.75, z), CHROME, 0.02)),
      ]),
      // The roof, with a glowing edge.
      painted(
        loft([
          { at: 2.78, w: 5, d: 2.8 },
          { at: 2.86, w: 5.16, d: 2.96 },
          { at: 3.12, w: 5.16, d: 2.96 },
          { at: 3.2, w: 5.02, d: 2.82 },
          { at: 3.42, w: 4.2, d: 2.1 },
          { at: 3.5, w: 3, d: 1.3 },
        ], { ...shape, crease: 0.45 }),
        (_x, y) => (y < 3.14 ? RED : 0xc3c6d2),
        undefined,
        SATIN,
      ),
      slab(2.92, 0.06, 0.34, 0xff9ab0, NEON),
      slab(3.04, 0.05, 0.34, 0x7ff0ea, NEON),
      ...[-2.2, -1.1, 0, 1.1, 2.2].map((x) => box(0.06, 0.06, 2.6, 0xa9acb8, at(x, 3.5, 0), SATIN, 0.02)),
      // Things on the roof.
      box(1.3, 0.55, 1, 0x9a96a4, at(-2.6, 3.72, -0.9), SATIN, 0.08),
      painted(new THREE.CylinderGeometry(0.36, 0.36, 0.06, 14), 0x35313d, at(-2.6, 4.01, -0.9)),
      ...[0, 1].map((i) => box(0.66, 0.03, 0.1, STEEL, at(-2.6, 4.05, -0.9, 0, (i * PI) / 2 + 0.4), CHROME, 0.01)),
      bar([3.1, 3.3, -1], [3.1, 4.2, -1], 0.17, STEEL, CHROME, 0.17, 10),
      painted(loft([{ at: 0, w: 0.3, d: 0.3 }, { at: 0.2, w: 0.04, d: 0.04 }]), STEEL, at(3.1, 4.24, -1), CHROME),
      // The entrance, with a striped awning.
      box(2, 2.5, 0.5, STEEL, at(0, 1.4, 2.6), CHROME, 0.12),
      box(1.3, 2.1, 0.1, 0x2f7f86, at(0, 1.22, 2.84), PAINT, 0.08),
      painted(new THREE.CylinderGeometry(0.32, 0.32, 0.12, 18), WARM, at(0, 1.72, 2.86, PI / 2), LIT),
      painted(new THREE.TorusGeometry(0.34, 0.05, 6, 18), STEEL, at(0, 1.72, 2.91), CHROME),
      bar([0.45, 0.9, 2.95], [0.45, 1.4, 2.95], 0.035, STEEL, CHROME),
      box(2.2, 0.16, 0.9, 0xa9a4b0, at(0, 0.08, 3.15), MATTE, 0.04),
      ...Array.from({ length: 8 }, (_, i) => box(0.31, 0.07, 1.05, i % 2 ? 0xffffff : TEAL, at(-1.05 + i * 0.3, 2.66, 3.2, 0.32), MATTE, 0.02)),
      // The sign stands on the roof, leaning back so it can be read from above.
      ...[-1.9, 0, 1.9].flatMap((x) => [bar([x, 3.2, 1.8], [x, 4.4, 1.4], 0.045, 0x4a4654), bar([x, 3.4, 0.6], [x, 4.2, 1.4], 0.035, 0x4a4654)]),
      box(5.2, 1.5, 0.12, 0x2a2740, at(0, 4.15, 1.5, -0.35), SATIN, 0.1),
      ...neonText('DINER', 0.27, 0xff5f8f, at(0, 3.61, 1.8, -0.35)),
    ]),
    0,
    1,
    0.6,
  );
}

/** What is left of the diner. */
export function dinerRemains(): Geo {
  const rng = createRng(7);
  const slabs = Array.from({ length: 20 }, (_, i) => {
    const color = [0xe7e3ee, RED, STEEL, 0x8d8794, TEAL][i % 5]!;
    const place = at(rng.range(-4, 4), rng.range(0.3, 0.8), rng.range(-2, 2), rng.range(-0.5, 0.5), rng.range(0, 3), rng.range(-0.5, 0.5));
    return box(rng.range(0.8, 2.6), 0.2, rng.range(0.7, 1.8), color, place, color === STEEL ? CHROME : MATTE);
  });
  const wall = 0xe7e3ee;
  return dusty(
    merged([
      painted(loft([{ at: 0, w: 5, d: 2.8 }, { at: 0.3, w: 4.9, d: 2.7 }], { sides: 28, square: 7 }), CHARRED),
      box(4.2, 1.9, 0.25, wall, at(-2.4, 0.95, -2.55)), // what still stands of the walls
      box(0.25, 1.4, 3, wall, at(4.7, 0.7, -0.6)),
      box(1.6, 0.9, 0.25, wall, at(3.2, 0.45, -2.55)),
      box(3.4, 0.9, 0.7, 0x3f7f86, at(-1.5, 0.6, -1.2, 0, 0.2, 0.12)), // the counter
      ...[-2.6, -1.7, -0.8].map((x) => painted(new THREE.CylinderGeometry(0.24, 0.1, 0.7, 10), RED, at(x, 0.6, -0.2, 0.1, 0, x * 0.1), SATIN)), // stools
      box(5.2, 1.5, 0.12, 0x2a2740, at(0.6, 0.9, 1.6, -1.1, 0.25, 0.1), SATIN), // the sign
      ...slabs,
    ]),
    0,
    1.4,
    0.9,
  );
}

/** A round old pump with a lamp on top. */
export const fuelPump = (): Geo =>
  dusty(
    merged([
      box(1.5, 0.18, 1.2, 0xb9b4c6, at(0, 0.09, 0), MATTE, 0.05),
      painted(
        loft([
          { at: 0.15, w: 0.4, d: 0.3 },
          { at: 0.85, w: 0.4, d: 0.3 },
          { at: 0.9, w: 0.43, d: 0.33 },
          { at: 0.98, w: 0.43, d: 0.33 },
          { at: 1.02, w: 0.4, d: 0.3 },
          { at: 1.5, w: 0.38, d: 0.29 },
          { at: 1.64, w: 0.24, d: 0.2 },
        ], { sides: 20, square: 4.5, crease: 0.6 }),
        (_x, y) => (y > 1 ? CREAM : y > 0.87 ? STEEL : RED),
        undefined,
        PAINT,
      ),
      ...BOTH.flatMap((s) => [
        painted(new THREE.CylinderGeometry(0.2, 0.2, 0.06, 16), 0xfffbe8, at(0, 1.28, s * 0.29, PI / 2), LIT), // the dial
        bar([0, 1.28, s * 0.33], [0.1, 1.38, s * 0.33], 0.014, 0xd03030),
      ]),
      painted(new THREE.CylinderGeometry(0.09, 0.11, 0.12, 10), STEEL, at(0, 1.68, 0), CHROME),
      painted(ball(0.24, 14), 0xfff2c8, at(0, 1.92, 0, 0, 0, 0, 1, 1, 0.6), LIT),
      hose([[0.38, 1.1, 0], [0.62, 0.9, 0.05], [0.64, 0.4, 0.08], [0.5, 0.3, 0.1], [0.46, 0.7, 0.12], [0.43, 0.8, 0.1]], 0.035, RUBBER),
      box(0.07, 0.24, 0.12, STEEL, at(0.45, 0.86, 0.1, 0.3), CHROME, 0.02),
    ]),
    0,
    0.7,
  );

export const fuelPumpRemains = (): Geo =>
  merged([
    painted(new THREE.CylinderGeometry(2.3, 2.7, 0.08, 24), CHARRED, at(0, 0.05, 0)),
    box(0.8, 0.35, 0.6, 0x6d2a33, at(0, 0.2, 0, 0.1, 0.4, 0.2), MATTE, 0.1),
    hose([[0.3, 0.2, 0], [0.9, 0.12, 0.3], [1.1, 0.12, -0.3], [0.7, 0.12, -0.7]], 0.04, RUBBER),
  ]);

/** Icing over a ring of dough, with an edge that runs down in drops. Faces +z. */
function icing(ring: number, tube: number, color: number, place: THREE.Matrix4): Geo {
  const around = 40;
  const across = 8;
  const positions: number[] = [];
  const index: number[] = [];
  for (let i = 0; i <= around; i++) {
    const a = (i / around) * PI * 2;
    const reach = 1.25 + 0.16 * sin(a * 5) + 0.12 * sin(a * 8 + 1);
    for (let k = 0; k <= across; k++) {
      const side = (k / across) * 2 - 1;
      const b = side * reach;
      // Thinner at the edges, where it dips into the dough.
      const r = tube * (0.98 + 0.1 * (1 - abs(side)) ** 0.4);
      const out = ring + sin(b) * r;
      positions.push(cos(a) * out, sin(a) * out, cos(b) * r);
      if (i < around && k < across) {
        const p = i * (across + 1) + k;
        index.push(p, p + 1, p + across + 1, p + 1, p + across + 2, p + across + 1);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return painted(g, color, place, { gloss: 0.6, glow: 0.35 });
}

/** A giant donut on a pole. */
export function donutSign(): Geo {
  const faces = [0, PI].map((turn) => at(0, 7.2, 0, 0, turn));
  const sprinkles = (face: THREE.Matrix4): Geo[] =>
    Array.from({ length: 18 }, (_, i) => {
      const a = (i / 18) * PI * 2;
      const out = 1.2 + sin(i * 4.1) * 0.28;
      const color = [0xfff3d6, TEAL, 0xffe14d, 0x9b6bff][i % 4]!;
      const place = at(cos(a) * out, sin(a) * out, 0.64 - abs(out - 1.2) * 0.25, 0, 0, i * 2.4).premultiply(face);
      return painted(new THREE.CapsuleGeometry(0.05, 0.16, 2, 6), color, place, LIT);
    });
  // Bulbs along the edge of the board.
  const bulbs = Array.from({ length: 14 }, (_, i) => {
    const a = ((i + 0.5) / 14) * PI * 2;
    const reach = Math.min(1.1 / abs(cos(a)), 0.36 / abs(sin(a)));
    return painted(ball(0.07, 6), 0xffe7a0, at(cos(a) * reach, 4.7 + sin(a) * reach, 0, 0, 0, 0, 1, 1, 2.3), NEON);
  });
  return dusty(
    merged([
      bar([0, 0, 0], [0, 6, 0], 0.2, STEEL, CHROME, 0.15, 12),
      painted(loft([{ at: 0, w: 0.5, d: 0.5 }, { at: 0.35, w: 0.42, d: 0.42 }, { at: 0.5, w: 0.22, d: 0.22 }], { sides: 12, square: 4 }), 0xb9b4c6),
      painted(new THREE.TorusGeometry(1.2, 0.6, 14, 36), 0xd69a55, at(0, 7.2, 0), { gloss: 0.15, glow: 0.12 }),
      ...faces.flatMap((f) => [icing(1.2, 0.6, 0xff7fb5, f), ...sprinkles(f)]),
      box(2.4, 0.9, 0.26, TEAL, at(0, 4.7, 0), PAINT, 0.12),
      ...BOTH.map((s) => box(1.6, 0.12, 0.3, 0xffffff, at(0, 4.7 + s * 0.12, 0), LIT, 0.03)),
      ...bulbs,
    ]),
    0,
    1.2,
  );
}

/** A tall lamp with two heads on arms that reach forward (+z) to either side. */
export function lampPost(): Geo {
  return merged([
    painted(loft([{ at: 0, w: 0.42, d: 0.42 }, { at: 0.4, w: 0.36, d: 0.36 }, { at: 0.55, w: 0.16, d: 0.16 }], { sides: 12, square: 4 }), 0xb9b4c6),
    bar([0, 0.4, 0], [0, 8.2, 0], 0.13, 0x6d7688, PAINT, 0.09, 10),
    ...BOTH.flatMap((s) => [
      hose([[0, 7.9, 0], [s * 0.45, 8.45, 0.3], [s * 1.15, 8.5, 0.75]], 0.07, 0x6d7688, PAINT),
      painted(roundBox(0.62, 0.24, 1.15, 0.1, 2), 0x525a6b, at(s * 1.3, 8.48, 0.95, 0, s * 0.7), PAINT),
      painted(roundBox(0.5, 0.12, 1, 0.05), 0xfff0c2, at(s * 1.3, 8.34, 0.95, 0, s * 0.7), NEON),
    ]),
  ]);
}

export function campfire(): Geo {
  const logs = [0, 1, 2, 3].map((i) => {
    const a = (i / 4) * PI * 2 + 0.3;
    return bar([cos(a) * 0.62, 0.08, sin(a) * 0.62], [-cos(a) * 0.12, 0.5, -sin(a) * 0.12], 0.11, WOOD, MATTE, 0.08, 8);
  });
  const stones = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => {
    const a = (i / 8) * PI * 2;
    return painted(ball(0.22, 7), i % 2 ? 0x8d8794 : 0x9c948f, at(cos(a) * 0.88, 0.08, sin(a) * 0.88, 0, i, 0.3, 1, 0.75, 0.85));
  });
  return merged([...logs, ...stones, painted(new THREE.CylinderGeometry(0.75, 0.75, 0.04, 14), CHARRED, at(0, 0.03, 0))]);
}

export function cactus(): Geo {
  const green = 0x5fae68;
  const column = (r: number, from: number, to: number, x: number, sides: number, ribs: number): Geo => {
    const slice = (y: number, w: number): { at: number; w: number; d: number; x: number } => ({ at: y, w, d: w, x });
    return painted(
      loft([slice(from, r * 0.7), slice(from + r, r), slice(to - r, r), slice(to - r * 0.3, r * 0.72), slice(to, 0.02)], {
        sides,
        crease: 1.3,
        ripple: (a) => 1 + 0.07 * cos(a * ribs),
      }),
      green,
    );
  };
  const elbow = (side: number, y: number, reach: number): Geo =>
    hose([[0, y, 0], [side * reach * 0.8, y, 0], [side * reach, y + 0.12, 0], [side * reach, y + 0.35, 0]], 0.18, green, MATTE, 5);
  return merged([
    column(0.4, -0.2, 2.8, 0, 20, 10),
    column(0.22, 1.5, 2.5, 0.95, 12, 6),
    elbow(1, 1.35, 0.95),
    column(0.2, 1.25, 2, -0.85, 12, 6),
    elbow(-1, 1.1, 0.85),
    painted(ball(0.15, 8), 0xff6fa5, at(0, 2.82, 0, 0, 0, 0, 1, 0.8, 1)),
    painted(ball(0.09, 6), 0xff6fa5, at(0.95, 2.52, 0)),
  ]);
}
