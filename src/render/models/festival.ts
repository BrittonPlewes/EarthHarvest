import * as THREE from 'three';
import { FESTIVAL } from '../../config/festival';
import { at, dusty, merged, painted } from '../geometry';
import { CHROME, LIT, MATTE, NEON, SATIN } from '../modelMaterial';
import { ball, bar, loft, roundBox, wheel } from './shapes';

type Geo = THREE.BufferGeometry;

const { PI, abs, atan2, floor, hypot } = Math;
const BOTH = [-1, 1] as const;
const STEEL = 0xc9ced8;
const BLACK = 0x221c28;
const WOOD = 0x9a6a40;

/** A rounded silver trailer, with a lit window. The door is on its right side, facing +x. */
export function trailer(): Geo {
  const shell = loft(
    [
      { at: -3, w: 0.35, d: 0.45 },
      { at: -2.85, w: 1.0, d: 1.05 },
      { at: -2.45, w: 1.22, d: 1.28 },
      { at: 2.45, w: 1.22, d: 1.28 },
      { at: 2.85, w: 1.0, d: 1.05 },
      { at: 3, w: 0.35, d: 0.45 },
    ],
    { along: 'z', square: 3.2, sides: 28, smooth: 2 },
  );
  return dusty(
    merged([
      painted(
        shell,
        (x, y, z) => {
          // A band of windows, and a seam every so often.
          if (y > 0.2 && y < 0.62 && abs(z) < 2.3 && abs(x) > 0.9) return abs(z - 1.2) < 0.55 ? 0xffd88a : 0x34404e;
          if (abs((z + 3) % 0.9) < 0.04) return 0xa7adb8;
          return 0xdde2ea;
        },
        at(0, 1.5, 0),
        CHROME,
      ),
      painted(roundBox(0.05, 0.36, 0.9, 0.02), 0xffd88a, at(1.2, 1.9, 1.2), LIT),
      painted(roundBox(0.06, 1.6, 0.75, 0.04), 0x8f97a4, at(1.21, 1.2, -0.6), SATIN), // door
      ...BOTH.flatMap((s) => wheel(s * 1.28, 0.38, 0.3, 0.38, 0.26, 0xc0c4cc, 0)),
      bar([0, 0.5, -2.9], [0, 0.42, -4], 0.06, BLACK), // hitch
      painted(roundBox(0.3, 0.5, 0.3, 0.05), 0x6d7688, at(0, 0.25, -3.9)),
      // An awning over the door, striped.
      painted(
        roundBox(1.1, 0.05, 2.2, 0.02),
        (_x, _y, z) => (floor((z + 2) * 2.5) % 2 === 0 ? 0xff5fa2 : 0xfff3d6),
        at(1.7, 2.35, -0.4, 0, 0, -0.18),
      ),
      ...[-1.4, 0.6].map((z) => bar([2.2, 0, z], [2.2, 2.3, z], 0.03, STEEL, CHROME)),
    ]),
    0,
    1,
    0.6,
  );
}

/** A dance stage under a truss, with speakers, a booth, a sunburst behind and a mirror ball. It faces +z. */
export function stage(): Geo {
  const [w, d, deck] = [4.5, 3.2, 1.2];
  const top = 6.4;
  const corners = BOTH.flatMap((sx) => BOTH.map((sz) => [sx * (w - 0.3), sz * (d - 0.3)] as const));
  const sunburst = (x: number, y: number): number => {
    const [cx, cy] = [x, y - 0];
    const r = hypot(cx, cy);
    if (r < 0.9) return 0xffe14d;
    const ray = floor(((atan2(cy, cx) + PI) / (PI * 2)) * 16) % 4;
    return [0xff4fd8, 0xff8a3c, 0xb46bff, 0x4fd8ff][ray]!;
  };
  const speaker = (x: number): Geo[] => [
    painted(roundBox(1.15, 2.3, 0.95, 0.06), BLACK, at(x, deck + 1.15, d - 0.8), SATIN),
    ...[0.6, 1.6].map((y) => painted(new THREE.CylinderGeometry(0.36, 0.36, 0.06, 18), 0x4a4452, at(x, deck + y, d - 0.31, PI / 2), SATIN)),
    ...[0.6, 1.6].map((y) => painted(new THREE.CylinderGeometry(0.12, 0.12, 0.08, 12), 0x1a161e, at(x, deck + y, d - 0.27, PI / 2))),
  ];
  return dusty(
    merged([
      // The deck, with a striped skirt and steps at the front.
      painted(roundBox(w * 2, deck, d * 2, 0.08), (x, y) => (y > deck / 2 - 0.05 ? 0x3d3448 : floor((x + w) * 1.5) % 2 === 0 ? 0x2a2433 : 0x4a2f5e), at(0, deck / 2, 0)),
      ...[0, 1].map((i) => painted(roundBox(2, deck * (1 - i * 0.5) * 0.66, 0.5, 0.04), 0x2a2433, at(0, (deck * (1 - i * 0.5) * 0.66) / 2, d + 0.25 + i * 0.5))),
      // The truss: four legs and a frame on top.
      ...corners.map(([x, z]) => bar([x, deck, z], [x, top, z], 0.1, STEEL, CHROME)),
      ...BOTH.map((s) => bar([-(w - 0.3), top, s * (d - 0.3)], [w - 0.3, top, s * (d - 0.3)], 0.1, STEEL, CHROME)),
      ...BOTH.map((s) => bar([s * (w - 0.3), top, -(d - 0.3)], [s * (w - 0.3), top, d - 0.3], 0.1, STEEL, CHROME)),
      // Lamps along the front of the truss.
      ...[-3.3, -2, -0.7, 0.7, 2, 3.3].map((x, i) =>
        painted(roundBox(0.34, 0.4, 0.34, 0.08), [0xff4fd8, 0x4fd8ff, 0xb46bff, 0x6bff9b, 0xffe14d, 0xff8a3c][i]!, at(x, top - 0.32, d - 0.3), NEON),
      ),
      // The sunburst behind the booth.
      painted(new THREE.PlaneGeometry(w * 2 - 1, top - deck - 0.6, 64, 36), sunburst, at(0, (top + deck) / 2, -(d - 0.35)), LIT),
      painted(roundBox(w * 2 - 0.8, top - deck - 0.4, 0.12, 0.04), BLACK, at(0, (top + deck) / 2, -(d - 0.2))),
      // The booth, its glowing front, and the decks on it.
      painted(roundBox(2.2, 1.1, 0.9, 0.06), 0x2a2433, at(0, deck + 0.55, -0.9), SATIN),
      painted(roundBox(2, 0.12, 0.04, 0.02), 0x4fd8ff, at(0, deck + 0.75, -0.43), NEON),
      ...BOTH.map((s) => painted(new THREE.CylinderGeometry(0.28, 0.28, 0.04, 16), 0x111014, at(s * 0.55, deck + 1.12, -0.9), SATIN)),
      ...speaker(-(w - 0.8)),
      ...speaker(w - 0.8),
      // The mirror ball.
      bar([0, top, 0], [0, top - 0.9, 0], 0.02, STEEL),
      painted(ball(0.45, 14), (x, y, z) => ((floor(x * 9) + floor(y * 9) + floor(z * 9)) % 2 === 0 ? 0xf6f8ff : 0x9aa2b4), at(0, top - 1.35, 0), CHROME),
    ]),
    0,
    0.8,
    0.4,
  );
}

/** A tall wooden figure with its arms raised, on a wooden tower. It faces +z. */
export function effigy(): Geo {
  return effigyModel().scale(FESTIVAL.effigyScale, FESTIVAL.effigyScale, FESTIVAL.effigyScale);
}

function effigyModel(): Geo {
  const plank = (y: number): number => (floor(y * 3) % 2 === 0 ? WOOD : 0x87582f);
  const charred = (y: number): number => (y < 0.5 ? 0x3a2a24 : plank(y));
  const beam = (from: readonly [number, number, number], to: readonly [number, number, number], r = 0.17): Geo => bar(from, to, r, 0x8e5f37, MATTE, r * 0.9, 8);
  return merged([
    // The tower: a frame of timber around a stack of planks.
    painted(
      loft([0, 0.6, 1.2, 1.8, 2.4, 3].map((y) => ({ at: y, w: 1.9 - y * 0.2, d: 1.9 - y * 0.2 })), { sides: 4, square: 6, crease: 0.5 }),
      (_x, y) => charred(y),
      at(0, 0, 0, 0, PI / 4),
    ),
    ...BOTH.flatMap((sx) => BOTH.map((sz) => beam([sx * 1.9, 0, sz * 1.9], [sx * 1.25, 3.05, sz * 1.25], 0.12))),
    // The figure: legs, a body, arms up in a V, and a lantern of a head.
    ...BOTH.map((s) => beam([s * 0.8, 3, 0], [s * 0.2, 5.4, 0])),
    beam([0, 5.2, 0], [0, 7.6, 0], 0.3),
    beam([-0.55, 7.2, 0], [0.55, 7.2, 0], 0.14),
    ...BOTH.map((s) => beam([s * 0.5, 7.2, 0], [s * 1.5, 8.9, 0], 0.13)),
    painted(
      loft([{ at: 0, w: 0.2, d: 0.2 }, { at: 0.25, w: 0.5, d: 0.45 }, { at: 0.85, w: 0.5, d: 0.45 }, { at: 1.15, w: 0.12, d: 0.12 }], { sides: 6, crease: 0.4 }),
      0x9a6a40,
      at(0, 7.7, 0),
    ),
    painted(ball(0.2, 8), 0xffc46b, at(0, 8.25, 0.3), LIT),
  ]);
}
