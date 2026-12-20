import * as THREE from 'three';
import type { ObstacleKind } from '../config/race';
import type { RoadSign } from '../systems/roadSigns';
import { at, dusty, merged, painted } from './geometry';
import { CHROME, LIT, MATTE, NEON, PAINT, SATIN } from './modelMaterial';
import { ball, bar, hose, loft, roundBox } from './models/shapes';

type Geo = THREE.BufferGeometry;
const BOTH = [-1, 1] as const;
const WOOD = 0x8a6242;
const STEEL = 0x8d93a5;
const CONCRETE = 0xbfb4ae;
const [YELLOW, BLACK, WHITE] = [0xf6c62f, 0x2a2438, 0xf8f4ec];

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
  ]).translate(0, 1, 0);
}

/** A barrier with a dug-up road behind it: heaps of dirt, cones and a roller. */
function roadWorks(): Geo {
  const ORANGE = 0xff7a2a;
  const heap = (x: number, z: number, w: number, h: number): Geo =>
    painted(loft([{ at: -0.5, w, d: w * 0.75 }, { at: h * 0.5, w: w * 0.62, d: w * 0.48 }, { at: h, w: 0.15, d: 0.15 }], { sides: 14, smooth: 2, ripple: (a) => 1 + Math.sin(a * 3 + x) * 0.09 }), 0x8a6a4c, at(x, 0, z));
  const cone = (x: number, z: number): Geo[] => [
    box(0.75, 0.08, 0.75, ORANGE, x, 0.2, z),
    painted(new THREE.CylinderGeometry(0.06, 0.28, 1, 12), ORANGE, at(x, 0.7, z), { gloss: 0.1, glow: 0.3 }),
    painted(new THREE.CylinderGeometry(0.135, 0.185, 0.24, 12), WHITE, at(x, 0.78, z), { gloss: 0.1, glow: 0.4 }),
  ];
  return merged([
    heap(-6.8, -1.2, 2.6, 2.3),
    heap(-2.9, -1.6, 1.9, 1.5),
    heap(8.4, -1.4, 1.7, 1.7),
    // The roller.
    painted(new THREE.CylinderGeometry(0.95, 0.95, 1.9, 24), STEEL, at(1.6, 1, -1.3, 0, 0, Math.PI / 2), SATIN),
    box(2, 0.9, 2.4, YELLOW, 3.2, 1.35, -1.3, PAINT),
    box(1.3, 0.14, 1.9, YELLOW, 4.2, 2.95, -1.3, PAINT),
    ...BOTH.flatMap((z) => [bar([3.75, 1.7, -1.3 + z * 0.8], [3.75, 2.95, -1.3 + z * 0.8], 0.06, BLACK), bar([4.65, 1.7, -1.3 + z * 0.8], [4.65, 2.95, -1.3 + z * 0.8], 0.06, BLACK)]),
    painted(new THREE.CylinderGeometry(0.85, 0.85, 1.8, 20), BLACK, at(4.7, 0.9, -1.3, Math.PI / 2), MATTE),
    ...[-9.4, -3.1, 3.1, 9.4].flatMap((x) => [bar([x, -0.5, 1.5], [x, 2.7, 1.5], 0.1, STEEL, SATIN), painted(ball(0.24, 10), 0xffa52e, at(x, 2.9, 1.5), NEON)]),
    ...stripes(-9.4, 9.4, 2.2, 0.55, 1.5, [ORANGE, WHITE], 1.2),
    ...stripes(-9.4, 9.4, 1.1, 0.4, 1.5, [WHITE, ORANGE], 1.2),
    ...[-7.8, -4.7, 0, 4.7, 7.8].flatMap((x) => cone(x, 2.6)),
  ]);
}

/** Where the picture goes on a road sign, which stands to the right of the road's middle. */
export const BOARD = { x: 6.3, y: 8.2, width: 11, height: 7.4 } as const;
function roadSign(): Geo {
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

export const OBSTACLE_MODELS: Record<ObstacleKind, () => Geo> = { powerLine, bridge, roadWorks, roadSign };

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

const SIGN_COLORS = { towns: ['#0f6b45', '#f4fff8'], service: ['#1f4f9c', '#f4f8ff'], notice: ['#fbf3dc', '#3a2c4a'] } as const;

/** Paints a road sign. */
export function signTexture(sign: RoadSign): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  const [width, height] = [880, 592];
  [canvas.width, canvas.height] = [width, height];
  const c = canvas.getContext('2d');
  if (c) {
    const [back, ink] = SIGN_COLORS[sign.style];
    c.fillStyle = back;
    c.fillRect(0, 0, width, height);
    c.strokeStyle = ink;
    c.lineWidth = 12;
    c.beginPath();
    c.roundRect(20, 20, width - 40, height - 40, 34);
    c.stroke();
    c.fillStyle = ink;
    c.textBaseline = 'middle';
    const write = (text: string, x: number, y: number, size: number, room: number): void => {
      do c.font = `900 ${(size -= 4)}px "Trebuchet MS", sans-serif`;
      while (c.measureText(text).width > room);
      c.fillText(text, x, y);
    };
    if (sign.style === 'towns') {
      sign.towns.forEach(({ name, miles }, i) => {
        const y = 130 + i * 166;
        c.textAlign = 'left';
        write(name, 66, y, 100, 545);
        c.textAlign = 'right';
        write(`${miles}`, width - 66, y, 100, 170);
      });
    } else {
      c.textAlign = 'center';
      const { lines } = sign;
      lines.forEach((line, i) => write(line, width / 2, height / 2 + (i - (lines.length - 1) / 2) * 158, i === 0 ? 128 : 104, 760));
    }
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}
