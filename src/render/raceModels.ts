import * as THREE from 'three';
import type { ObstacleKind } from '../config/race';
import { at, dusty, merged, painted } from './geometry';
import { CHROME, LIT, MATTE, NEON, PAINT, SATIN } from './modelMaterial';
import { ball, bar, hose, roundBox } from './models/shapes';
import { patrolCar } from './models/vehicles';

type Geo = THREE.BufferGeometry;
const BOTH = [-1, 1] as const;
const WOOD = 0x8a6242;
const STEEL = 0x8d93a5;
const CONCRETE = 0xbfb4ae;
const [YELLOW, BLACK, RED, WHITE] = [0xf6c62f, 0x2a2438, 0xe8453a, 0xf8f4ec];

const box = (w: number, h: number, d: number, color: number, x: number, y: number, z: number, finish = MATTE, turn = 0): Geo => painted(roundBox(w, h, d, 0.05), color, at(x, y, z, 0, 0, turn), finish);
/** A board in two colors, from `from` to `to`. Shines a little, so it is seen in time. */
const stripes = (from: number, to: number, y: number, h: number, z: number, colors: readonly [number, number], size = 1): Geo[] => {
  const n = Math.round((to - from) / size);
  const w = (to - from) / n;
  return Array.from({ length: n }, (_, i) => painted(new THREE.BoxGeometry(w, h, 0.16), colors[i % 2]!, at(from + (i + 0.5) * w, y, z), { gloss: 0.1, glow: 0.35 }));
};

/** Wires between two wooden masts, with bright balls on them. */
function powerLine(): Geo {
  const HALF = 13;
  const sag = (x: number): number => 5 + (x / HALF) ** 2 * 0.8;
  return merged([
    ...BOTH.flatMap((s) => [
      bar([s * HALF, -2, 0], [s * HALF, 7.9, 0], 0.26, WOOD, MATTE, 0.18, 9),
      box(0.22, 0.26, 3, WOOD, s * HALF, 6.6, 0),
      ...[-1.2, 0, 1.2].map((z) => painted(ball(0.16, 8), 0x7fd0c8, at(s * HALF, 6.8, z), CHROME)),
      // On to the next mast, out of sight.
      ...[-1.2, 1.2].map((z) => hose([[s * HALF, 6.8, z], [s * 30, 5.7, z], [s * 46, 6.9, z]], 0.05, BLACK, MATTE, 8)),
    ]),
    ...[-1.2, 0, 1.2].map((z) => hose([-1, -0.5, 0, 0.5, 1].map((k) => [k * HALF, k === -1 || k === 1 ? 6.8 : sag(k * HALF) + 0.15, z * 0.5] as const), 0.06, BLACK, MATTE, 20)),
    ...[-9, -6, -3, 0, 3, 6, 9].map((x, i) => painted(ball(0.46, 14), i % 2 ? WHITE : 0xff7a2a, at(x, sag(x) + 0.2, 0), { gloss: 0.3, glow: 0.7 })),
  ]);
}

/** A road across, on concrete legs. */
function bridge(): Geo {
  return merged([
    box(120, 1.5, 6.4, CONCRETE, 0, 6.15, 0),
    ...BOTH.flatMap((z) => [
      box(120, 0.9, 0.25, 0xa89c98, 0, 7.3, z * 3.1),
      ...stripes(-7, 7, 5.7, 0.62, z * 3.28, [YELLOW, BLACK], 1.4),
      ...[-40, -24, -8, 8, 24, 40].map((x) => bar([x, 6.7, z * 3], [x, 10.7, z * 3], 0.1, STEEL, SATIN, 0.07)),
      ...[-40, -24, -8, 8, 24, 40].map((x) => painted(ball(0.32, 10), 0xfff0c2, at(x, 10.8, z * 3), NEON)),
    ]),
    ...[-26, -8.3, 8.3, 26].flatMap((x) => [box(1.9, 12, 5, CONCRETE, x, -0.4, 0), box(2.7, 0.7, 5.9, 0xa89c98, x, 5.2, 0)]),
    ...BOTH.flatMap((s) => BOTH.map((z) => painted(ball(0.2, 8), 0xff4030, at(s * 7.3, 4, z * 2.6), NEON))),
  ]);
}

/** Patrol cars side by side behind a high barrier. */
function roadblock(): Geo {
  const car = patrolCar();
  const cars = [-6.2, 0, 6.2].map((x, i) => car.clone().applyMatrix4(at(x, 0.8, -0.6, 0, i % 2 ? Math.PI / 2 + 0.12 : -Math.PI / 2 + 0.1)));
  car.dispose();
  return merged([
    ...cars,
    ...[-9.4, -3.1, 3.1, 9.4].flatMap((x) => [bar([x, -0.5, 1.5], [x, 4.1, 1.5], 0.1, STEEL, SATIN), bar([x, 0, 2.3], [x, 3, 1.5], 0.06, STEEL, SATIN), painted(ball(0.24, 10), 0xffa52e, at(x, 4.25, 1.5), NEON)]),
    ...stripes(-9.4, 9.4, 3.55, 0.65, 1.5, [RED, WHITE], 1.2),
    ...stripes(-9.4, 9.4, 1.7, 0.45, 1.5, [WHITE, RED], 1.2),
  ]);
}

/** Where the picture goes on the billboard, which stands to the right of the road's middle. */
export const BOARD = { x: 6.3, y: 8.2, width: 11, height: 7.4 } as const;
function billboard(): Geo {
  const { x, y, width, height } = BOARD;
  const low = y - height / 2;
  return dusty(
    merged([
      box(width + 0.5, height + 0.5, 0.3, 0xe6e2da, x, y, -0.05, SATIN),
      ...[1.2, 4.6, 8, 11.4].map((p) => bar([p, -1.5, -0.35], [p, low + 1, -0.35], 0.2, STEEL, SATIN, 0.2, 8)),
      ...[1.2, 4.6, 8].flatMap((p) => [bar([p, 0.2, -0.35], [p + 3.4, low, -0.35], 0.09, STEEL, SATIN), bar([p, low, -0.35], [p + 3.4, 0.2, -0.35], 0.09, STEEL, SATIN)]),
      ...stripes(0.9, 11.9, 1.1, 0.9, 0.1, [YELLOW, BLACK], 1.1),
      ...stripes(0.9, 11.9, 3.2, 0.7, 0.1, [BLACK, YELLOW], 1.1),
      // Lamps that light up the picture.
      ...[2.6, 6.3, 10].flatMap((p) => [bar([p, low, 0], [p, low - 0.4, 1.2], 0.06, BLACK), painted(roundBox(0.7, 0.25, 0.4, 0.08), 0xfff0c2, at(p, low - 0.35, 1.2), LIT)]),
    ]),
    0,
    1.5,
    0.4,
  );
}

export const OBSTACLE_MODELS: Record<ObstacleKind, () => Geo> = { powerLine, bridge, roadblock, billboard };

/** Stacked crates, with a green band so they stand out from the rocks. */
export const crates = (): Geo => {
  const crate = (x: number, y: number, z: number, size: number, turn: number): Geo[] =>
    [
      painted(roundBox(size, size, size, 0.06), 0xc78f52, undefined, MATTE),
      ...BOTH.map((s) => painted(new THREE.BoxGeometry(size + 0.05, 0.16, size + 0.05), 0x8f5f34, at(0, s * size * 0.4, 0))),
      painted(new THREE.BoxGeometry(size + 0.07, 0.24, size + 0.07), 0x7dff9a, undefined, LIT),
    ].map((g) => g.applyMatrix4(at(x, y, z, 0, turn)));
  return merged([...crate(-0.6, 0.6, 0, 1.2, 0.2), ...crate(0.75, 0.55, 0.2, 1.1, -0.3), ...crate(0.05, 1.7, 0.1, 1, 0.5)]);
};

/** A post with a reflector, to show where the road goes in the dark. */
export const roadPost = (): Geo => merged([box(0.16, 1.1, 0.1, WHITE, 0, 0.5, 0, PAINT), painted(new THREE.BoxGeometry(0.18, 0.22, 0.14), 0xffb13d, at(0, 0.82, 0), NEON)]);

const POSTERS = [
  { back: '#f7c948', ink: '#3a2352', lines: ['HAVE YOU SEEN', 'THIS SAUCER?'], saucer: true },
  { back: '#ff7fb5', ink: '#fffaf0', lines: ["DON'T LOOK UP!", 'DONUTS AHEAD'], saucer: false },
  { back: '#2f9c95', ink: '#fffbe6', lines: ['KEEP OUR SKIES', 'UFO-FREE'], saucer: true },
  { back: '#5a4fb5', ink: '#ffe46b', lines: ['MISSING: 1 COW', 'ANSWERS TO "MOO"'], saucer: false },
] as const;
export const POSTER_COUNT = POSTERS.length;

/** What is on a billboard. */
export function posterTexture(index: number): THREE.CanvasTexture {
  const { back, ink, lines, saucer } = POSTERS[index % POSTERS.length]!;
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [880, 592];
  const c = canvas.getContext('2d');
  if (c) {
    c.fillStyle = back;
    c.fillRect(0, 0, 880, 592);
    c.strokeStyle = ink;
    c.lineWidth = 14;
    c.strokeRect(22, 22, 836, 548);
    c.fillStyle = ink;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    lines.forEach((line, i) => {
      let size = 124;
      do c.font = `900 ${(size -= 4)}px "Trebuchet MS", sans-serif`;
      while (c.measureText(line).width > 770);
      c.fillText(line, 440, saucer ? 345 + i * 125 : 220 + i * 160);
    });
    if (saucer) {
      c.beginPath();
      c.ellipse(440, 160, 72, 72, 0, Math.PI, 0);
      c.fill();
      c.beginPath();
      c.ellipse(440, 180, 170, 42, 0, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = back;
      for (const x of [-110, -55, 0, 55, 110]) {
        c.beginPath();
        c.arc(440 + x, 182, 11, 0, Math.PI * 2);
        c.fill();
      }
    }
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}
