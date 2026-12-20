import * as THREE from 'three';
import { at, dusty, merged, painted } from '../geometry';
import { CHROME, GLASS, LIT, MATTE, PAINT, SATIN, type Finish } from '../modelMaterial';
import { ball, bar, flower, loft, roundBox, sideways, wheel, type Section } from './shapes';

type Geo = THREE.BufferGeometry;

const WINDOW = 0x27324e;
const STEEL = 0xcfd3dc;
const RUBBER = 0x221c28;
const HEADLIGHT = 0xfff0b8;
const TAILLIGHT = 0xff3b30;
const AMBER = 0xffa52e;

const SIDES = [-1, 1] as const;
const bothSides = (make: (side: -1 | 1) => Geo | Geo[]): Geo[] => SIDES.flatMap((s) => make(s));

const box = (w: number, h: number, d: number, color: number, place: THREE.Matrix4, finish: Finish = PAINT, r = 0.06): Geo =>
  painted(roundBox(w, h, d, r), color, place, finish);

/** Round lamps facing along z, away from the middle. */
const lamps = (x: number, y: number, z: number, r: number, color: number): Geo[] =>
  bothSides((s) => [
    painted(new THREE.CylinderGeometry(r * 1.22, r * 1.22, 0.07, 12), STEEL, at(x * s, y, z, Math.PI / 2), CHROME),
    painted(ball(r, 10), color, at(x * s, y, z + Math.sign(z) * 0.02, 0, 0, 0, 1, 1, 0.45), LIT),
  ]);

/** Windows all around, posts at the corners and a roof. Sections run from the bottom of the glass to the top. */
function cabin(low: Section, high: Section, color: number, middle: readonly number[] = []): Geo[] {
  const rise = high.at - low.at;
  // Where the edge of the glass is. `along` runs from -1 (back) to 1 (front).
  const edge = (s: Section, side: number, along: number): [number, number, number] => [side * s.w * (Math.abs(along) < 1 ? 0.99 : 0.93), s.at, (s.o ?? 0) + along * s.d * (Math.abs(along) < 1 ? 1 : 0.93)];
  const roof = (y: number, w: number, d: number): Section => ({ ...high, at: y, w, d });
  return [
    painted(loft([low, high], { sides: 20, square: 7, crease: 0.4 }), WINDOW, undefined, GLASS),
    ...bothSides((s) => [-1, ...middle, 1].map((k) => bar(edge(low, s, k), edge(high, s, k), 0.075, color, PAINT, 0.075, 6))),
    painted(
      loft([
        roof(high.at - 0.03, high.w + 0.03, high.d + 0.03),
        roof(high.at + rise * 0.1 + 0.03, high.w + 0.02, high.d + 0.02),
        roof(high.at + rise * 0.2 + 0.05, high.w * 0.82, high.d * 0.88),
      ], { sides: 20, square: 6, crease: 0.9 }),
      color,
      undefined,
      PAINT,
    ),
  ];
}

/** Black and white, with a push bar. The flashing lights on the roof are drawn separately. The origin is its middle. */
export function patrolCar(): Geo {
  const black = 0x24273f;
  const white = 0xf4f4fa;
  return dusty(
    merged([
      painted(
        loft([
          { at: -2.2, w: 0.8, d: 0.17, o: -0.14 },
          { at: -2.1, w: 0.95, d: 0.28, o: -0.1 },
          { at: -1.5, w: 1.01, d: 0.35, o: -0.07 },
          { at: -0.95, w: 1.02, d: 0.36, o: -0.08 },
          { at: 0.75, w: 1.02, d: 0.35, o: -0.09 },
          { at: 1.5, w: 1, d: 0.31, o: -0.12 },
          { at: 2.05, w: 0.94, d: 0.25, o: -0.15 },
          { at: 2.19, w: 0.8, d: 0.15, o: -0.17 },
        ], { sides: 20, square: 5, along: 'z', smooth: 1, crease: 1 }),
        (_x, _y, z) => (z > -0.95 && z < 0.75 ? white : black),
        undefined,
        PAINT,
      ),
      ...cabin({ at: 0.2, w: 0.92, d: 1.28, o: -0.3 }, { at: 0.64, w: 0.72, d: 0.78, o: -0.34 }, white, [0.02]),
      box(1.35, 0.07, 0.3, RUBBER, at(0, 0.8, -0.25), SATIN, 0.03),
      ...[-2.16, 2.16].map((z) => box(1.9, 0.16, 0.16, 0x3a3d52, at(0, -0.36, z), SATIN)),
      ...bothSides((s) => bar([s * 0.38, -0.42, 2.26], [s * 0.38, 0.02, 2.26], 0.045, RUBBER)), // push bar
      ...[-0.3, -0.08].map((y) => bar([-0.42, y, 2.27], [0.42, y, 2.27], 0.035, RUBBER)),
      ...lamps(0.68, -0.1, 2.12, 0.13, HEADLIGHT),
      ...bothSides((s) => [
        box(0.34, 0.13, 0.06, TAILLIGHT, at(s * 0.66, -0.02, -2.15), LIT, 0.03),
        box(0.16, 0.13, 0.09, white, at(s * 1.02, 0.3, 0.72), PAINT, 0.04), // mirrors
        ...[-0.55, 0.25].map((z) => box(0.03, 0.04, 0.18, STEEL, at(s * 1.02, 0.08, z), CHROME, 0.01)),
        painted(new THREE.CylinderGeometry(0.2, 0.2, 0.03, 5), 0xe0b040, sideways(s * 1.02, -0.14, 0.12, s), CHROME), // badge
        ...[-1.4, 1.4].flatMap((z) => wheel(s * 1.04, -0.39, z, 0.36, 0.26, STEEL)),
      ]),
      box(0.5, 0.13, 0.03, 0xfff8e0, at(0, -0.12, -2.21), MATTE, 0.01),
    ]),
    -0.75,
    0.15,
  );
}

/** An ordinary car, pale so that each one can be tinted. A taxi is yellow, with a sign on the roof. */
export function sedan(taxi = false): Geo {
  const body = taxi ? 0xffc93c : 0xf2f0ec;
  const trim = 0x3a3d52;
  return dusty(
    merged([
      painted(
        loft([
          { at: -2.15, w: 0.8, d: 0.17, o: -0.14 },
          { at: -2.05, w: 0.95, d: 0.28, o: -0.1 },
          { at: -1.45, w: 1, d: 0.34, o: -0.07 },
          { at: 0.75, w: 1, d: 0.34, o: -0.09 },
          { at: 1.5, w: 0.98, d: 0.3, o: -0.12 },
          { at: 2.02, w: 0.92, d: 0.24, o: -0.15 },
          { at: 2.15, w: 0.8, d: 0.15, o: -0.17 },
        ], { sides: 20, square: 5, along: 'z', smooth: 1, crease: 1 }),
        (_x, y) => (taxi && y > -0.2 && y < -0.1 ? 0x2a2630 : body),
        undefined,
        PAINT,
      ),
      ...cabin({ at: 0.2, w: 0.9, d: 1.2, o: -0.28 }, { at: 0.62, w: 0.7, d: 0.74, o: -0.32 }, body, [0.02]),
      ...(taxi
        ? [box(0.62, 0.22, 0.26, 0xfff6d8, at(0, 0.86, -0.3), LIT, 0.05), box(0.66, 0.05, 0.3, 0x2a2630, at(0, 0.74, -0.3), SATIN, 0.02)]
        : []),
      ...[-2.12, 2.12].map((z) => box(1.85, 0.15, 0.15, trim, at(0, -0.36, z), SATIN)),
      ...lamps(0.66, -0.1, 2.08, 0.12, HEADLIGHT),
      ...bothSides((s) => [
        box(0.34, 0.12, 0.06, TAILLIGHT, at(s * 0.64, -0.02, -2.1), LIT, 0.03),
        box(0.15, 0.12, 0.09, body, at(s * 1, 0.3, 0.7), PAINT, 0.04),
        ...[-0.55, 0.25].map((z) => box(0.03, 0.04, 0.18, STEEL, at(s * 1, 0.08, z), CHROME, 0.01)),
        ...[-1.35, 1.35].flatMap((z) => wheel(s * 1.02, -0.39, z, 0.35, 0.25, STEEL)),
      ]),
      box(0.5, 0.13, 0.03, 0xfff8e0, at(0, -0.12, -2.17), MATTE, 0.01),
    ]),
    -0.75,
    0.15,
  );
}

/** A big black car without markings. Its flashing lights sit behind the grille and are drawn separately. */
export function fbiCar(): Geo {
  const black = 0x171922;
  return dusty(
    merged([
      painted(
        loft([
          { at: -2.5, w: 0.9, d: 0.34, o: -0.12 },
          { at: -2.4, w: 1.03, d: 0.46, o: -0.06 },
          { at: -1.4, w: 1.07, d: 0.5, o: -0.04 },
          { at: 0.9, w: 1.07, d: 0.5, o: -0.04 },
          { at: 1.7, w: 1.05, d: 0.46, o: -0.07 },
          { at: 2.35, w: 1, d: 0.4, o: -0.11 },
          { at: 2.48, w: 0.88, d: 0.3, o: -0.14 },
        ], { sides: 20, square: 6, along: 'z', smooth: 1, crease: 1 }),
        black,
        undefined,
        PAINT,
      ),
      ...cabin({ at: 0.42, w: 0.98, d: 1.6, o: -0.65 }, { at: 0.92, w: 0.84, d: 1.28, o: -0.72 }, black, [-0.3, 0.3]),
      ...bothSides((s) => bar([s * 0.72, 1.13, -1.8], [s * 0.72, 1.13, 0.3], 0.03, STEEL, CHROME)), // roof rails
      bar([0.5, 1.1, -1.7], [0.56, 1.75, -1.95], 0.014, RUBBER), // antenna
      box(1.15, 0.4, 0.06, 0x0b0c12, at(0, -0.08, 2.46), GLASS, 0.03), // grille
      ...[-0.22, -0.08, 0.06].map((y) => box(1.12, 0.03, 0.05, STEEL, at(0, y, 2.5), CHROME, 0.01)),
      ...[-2.5, 2.5].map((z) => box(2.05, 0.2, 0.18, 0x23252f, at(0, -0.47, z), SATIN)),
      ...lamps(0.78, -0.04, 2.42, 0.13, HEADLIGHT),
      ...bothSides((s) => [
        box(0.13, 0.42, 0.06, TAILLIGHT, at(s * 0.92, 0.06, -2.44), LIT, 0.03),
        box(0.2, 0.17, 0.1, black, at(s * 1.14, 0.5, 0.75), PAINT, 0.05), // mirrors
        ...[-0.95, 0.1].map((z) => box(0.03, 0.04, 0.2, STEEL, at(s * 1.075, 0.16, z), CHROME, 0.01)),
        box(0.16, 0.06, 2.1, STEEL, at(s * 1.1, -0.52, 0), CHROME, 0.02), // running board
        ...[-1.55, 1.55].flatMap((z) => wheel(s * 1.06, -0.47, z, 0.43, 0.28, STEEL)),
      ]),
      box(0.5, 0.13, 0.03, 0xfff8e0, at(0, -0.14, -2.52), MATTE, 0.01),
    ]),
    -0.9,
    0.08,
  );
}

/** An old, round pickup truck. The origin is its middle. */
export function pickup(paint = 0x62bcae): Geo {
  const cream = 0xeee2c6;
  return dusty(
    merged([
      box(1.5, 0.22, 5, RUBBER, at(0, -0.32, 0), MATTE),
      painted(
        loft([
          { at: 0.75, w: 0.8, d: 0.42, o: 0.14 },
          { at: 1.5, w: 0.76, d: 0.42, o: 0.13 },
          { at: 2.2, w: 0.64, d: 0.37, o: 0.09 },
          { at: 2.45, w: 0.48, d: 0.26, o: 0.04 },
        ], { sides: 16, square: 3.2, along: 'z', smooth: 1, crease: 1 }),
        paint,
        undefined,
        PAINT,
      ),
      painted(
        loft([{ at: -0.3, w: 0.88, d: 0.74, o: 0.28 }, { at: 0.2, w: 0.96, d: 0.78, o: 0.28 }, { at: 0.52, w: 0.93, d: 0.74, o: 0.26 }], { sides: 20, square: 5 }),
        paint,
        undefined,
        PAINT,
      ),
      ...cabin({ at: 0.5, w: 0.89, d: 0.7, o: 0.26 }, { at: 0.97, w: 0.76, d: 0.56, o: 0.2 }, paint),
      ...[-0.45, -0.15, 0.15, 0.45].map((x) => painted(ball(0.1, 8), HEADLIGHT, at(x, 1.17, 0.5), LIT)),
      bar([-0.62, 1.1, 0.46], [0.62, 1.1, 0.46], 0.03, STEEL, CHROME),
      // The bed, with a rounded rail on top and a spare wheel inside.
      box(1.76, 0.08, 2.15, 0x6b4a36, at(0, -0.1, -1.5), MATTE, 0.02),
      ...[-0.6, -0.3, 0, 0.3, 0.6].map((x) => box(0.03, 0.03, 2.1, STEEL, at(x, -0.05, -1.5), SATIN, 0.01)),
      box(1.8, 0.5, 0.08, paint, at(0, 0.14, -0.46)),
      box(1.84, 0.5, 0.1, cream, at(0, 0.12, -2.56)),
      ...wheel(0.001, 0, 0, 0.36, 0.22, STEEL, 0).map((g) => g.applyMatrix4(at(0.35, 0.16, -0.95, 0, 0, Math.PI / 2))),
      ...bothSides((s) => [
        box(0.1, 0.5, 2.15, paint, at(s * 0.88, 0.14, -1.5)),
        bar([s * 0.88, 0.4, -0.46], [s * 0.88, 0.4, -2.56], 0.055, paint, PAINT),
        ...[1.65, -1.65].map((z) => painted(ball(0.62, 14), paint, at(s * 0.82, -0.2, z, 0, 0, 0, 0.36, 0.78, 1.12), PAINT)), // fenders
        box(0.26, 0.07, 1.7, RUBBER, at(s * 0.93, -0.42, 0), MATTE, 0.03), // running board
        bar([s * 0.9, 0.5, 0.85], [s * 1.0, 0.66, 0.95], 0.02, STEEL, CHROME),
        painted(ball(0.1, 8), STEEL, at(s, 0.68, 0.95, 0, 0, 0, 0.9, 1, 0.35), CHROME),
        ...[-1.65, 1.65].flatMap((z) => wheel(s * 1.04, -0.36, z, 0.44, 0.3, cream, 0)),
      ]),
      ...lamps(0.72, 0.1, 2.28, 0.15, HEADLIGHT),
      ...lamps(0.78, -0.16, -2.58, 0.08, TAILLIGHT),
      ...[-0.18, -0.06, 0.06, 0.18, 0.3].map((y) =>
        box(0.72 - Math.abs(y - 0.04) * 0.7, 0.05, 0.08, STEEL, at(0, y, 2.46 - Math.max(0, y) * 0.35), CHROME, 0.02),
      ),
      box(1.9, 0.14, 0.14, STEEL, at(0, -0.36, 2.52), CHROME),
      box(1.7, 0.14, 0.12, STEEL, at(0, -0.36, -2.6), CHROME),
    ]),
    -0.8,
    0.25,
  );
}

interface VanLook {
  body: number;
  top: number;
  trim: number;
  extras: Geo[];
}

/** A round camper van, nose toward +z. The origin is on the ground. */
function van({ body, top, trim, extras }: VanLook): Geo {
  const shell: Section[] = [
    { at: 0.36, w: 0.98, d: 2.18 },
    { at: 0.5, w: 1.1, d: 2.34 },
    { at: 1.1, w: 1.14, d: 2.39 },
    { at: 1.36, w: 1.13, d: 2.37 },
    { at: 1.42, w: 1.15, d: 2.4 },
    { at: 1.5, w: 1.11, d: 2.34 },
  ];
  return dusty(
    merged([
      painted(loft(shell, { sides: 20, square: 6, crease: 0.7 }), (_x, y) => (y > 1.36 ? trim : body), undefined, PAINT),
      ...cabin({ at: 1.46, w: 1.09, d: 2.3 }, { at: 2.06, w: 1, d: 2.12, o: -0.04 }, top, [-0.5, 0, 0.5]),
      bar([0, 1.46, 2.28], [0, 2.06, 2.06], 0.05, top, PAINT), // between the windshields
      ...bothSides((s) => bar([s * 0.85, 1.36, 2.34], [0, 0.6, 2.37], 0.035, trim, PAINT)), // the pointed panel on the nose
      painted(new THREE.CylinderGeometry(0.2, 0.2, 0.06, 16), STEEL, at(0, 1.2, 2.39, Math.PI / 2), CHROME),
      ...lamps(0.76, 0.92, 2.36, 0.17, HEADLIGHT),
      ...lamps(0.85, 0.86, -2.36, 0.1, TAILLIGHT),
      ...[2.42, -2.42].map((z) => box(2.1, 0.16, 0.14, trim, at(0, 0.48, z))),
      ...bothSides((s) => [
        ...[-0.32, 0.74, 1.42].map((z) => box(0.02, 0.78, 0.03, 0x1d1620, at(s * 1.135, 0.95, z), MATTE, 0.005)), // door gaps
        ...[-0.14, 1.28].map((z) => box(0.05, 0.05, 0.2, STEEL, at(s * 1.15, 1.18, z), CHROME, 0.02)),
        bar([s * 1.08, 1.5, 1.95], [s * 1.2, 1.62, 2.1], 0.02, STEEL, CHROME),
        painted(ball(0.12, 8), STEEL, at(s * 1.21, 1.68, 2.1, 0, 0, 0, 0.8, 1, 0.35), CHROME),
        ...[-1.5, 1.5].flatMap((z) => wheel(s * 1.14, 0.43, z, 0.43, 0.3, 0xf2ead8)),
      ]),
      ...extras,
    ]),
    0,
    1,
  );
}

export const camperVan = (): Geo =>
  van({
    body: 0x37a6a0,
    top: 0xf6ead2,
    trim: 0xfff6e4,
    extras: [
      // A roof rack with luggage.
      ...[-1.5, -0.5, 0.5].map((z) => bar([-0.8, 2.36, z], [0.8, 2.36, z], 0.03, STEEL, CHROME)),
      ...bothSides((s) => bar([s * 0.8, 2.38, -1.7], [s * 0.8, 2.38, 0.7], 0.03, STEEL, CHROME)),
      box(0.7, 0.26, 1, 0xa0623a, at(-0.35, 2.5, -1), SATIN),
      box(0.6, 0.2, 0.6, 0xe8c14a, at(0.4, 2.47, -1.2), SATIN),
      painted(new THREE.CylinderGeometry(0.13, 0.13, 1.2, 10), 0x5a8a4a, at(0, 2.5, 0.15, 0, 0, Math.PI / 2)),
      ...[-0.35, 0.35].map((x) => painted(new THREE.CylinderGeometry(0.14, 0.14, 0.05, 10), 0x6b4226, at(x, 2.5, 0.15, 0, 0, Math.PI / 2))),
    ],
  });

export const flowerVan = (): Geo =>
  van({
    body: 0xf08a3c,
    top: 0xbfe6a8,
    trim: 0xfff3d6,
    extras: [
      ...flower(at(0, 2.26, 0.45), 0xff5fa2, 0xffe14d, 1.5),
      ...flower(at(0.3, 2.25, -0.85, 0, 0.5), 0xfff3d6, 0xff8a3c, 1.2),
      ...flower(at(-0.42, 2.24, -1.35, 0, 1), 0x9b6bff, 0xffe14d, 1),
      ...bothSides((s) => [
        ...flower(sideways(s * 1.15, 0.92, 0.2, s), 0xff5fa2, 0xffe14d, 0.9),
        ...flower(sideways(s * 1.14, 1.08, -0.72, s), 0xfff3d6, 0xffe14d, 0.65),
      ]),
    ],
  });

/** A long-nosed truck with a trailer full of donuts. The origin is on the ground. */
export function truck(): Geo {
  const red = 0xd0443a;
  const rib = 0xd5d0c6;
  const donut = (s: number): Geo[] => [
    painted(new THREE.TorusGeometry(0.62, 0.3, 8, 20), 0xd69a55, at(s * 1.2, 2.75, -2, 0, Math.PI / 2, 0, 1, 1, 0.3)),
    painted(new THREE.TorusGeometry(0.62, 0.25, 8, 20), 0xff7fb5, at(s * 1.25, 2.75, -2, 0, Math.PI / 2, 0, 1, 1, 0.3), SATIN),
  ];
  return dusty(
    merged([
      // Trailer, with ribs on its sides and roof.
      painted(roundBox(2.46, 2.7, 8.9, 0.1), 0xeee9df, at(0, 2.42, -2), SATIN),
      ...Array.from({ length: 12 }, (_, i) => box(2.3, 0.05, 0.06, rib, at(0, 3.77, -6.1 + i * 0.75), SATIN, 0.02)),
      ...bothSides((s) => [
        box(0.06, 0.36, 8.8, red, at(s * 1.23, 1.5, -2), PAINT, 0.02),
        ...[-6.2, -5.2, -4.2, 0.2, 1.2, 2.2].map((z) => box(0.06, 1.7, 0.07, rib, at(s * 1.23, 2.75, z), SATIN, 0.02)),
        ...donut(s),
        ...[-6.2, -2, 2.2].map((z) => painted(ball(0.06, 6), AMBER, at(s * 1.25, 3.6, z), LIT)),
        box(0.42, 0.24, 0.05, TAILLIGHT, at(s * 0.95, 1, -6.47), LIT, 0.02),
        bar([s * 0.7, 0.2, -0.6], [s * 0.7, 1, -0.6], 0.07, STEEL, SATIN), // trailer legs
      ]),
      box(0.03, 2.4, 0.04, 0x8d8794, at(0, 2.42, -6.45), MATTE, 0.01),
      box(1.3, 0.3, 12.3, RUBBER, at(0, 0.86, 0), MATTE),
      // Cab and hood.
      painted(
        loft([{ at: 0.95, w: 1.12, d: 0.95, o: 3.85 }, { at: 1.2, w: 1.2, d: 1, o: 3.85 }, { at: 2.3, w: 1.2, d: 1, o: 3.85 }], { sides: 20, square: 7 }),
        red,
        undefined,
        PAINT,
      ),
      ...cabin({ at: 2.28, w: 1.15, d: 0.94, o: 3.85 }, { at: 2.9, w: 1.05, d: 0.78, o: 3.78 }, red, [-0.25]),
      painted(
        loft([
          { at: 4.7, w: 0.98, d: 0.6, o: 1.62 },
          { at: 5.6, w: 0.9, d: 0.56, o: 1.56 },
          { at: 6.2, w: 0.82, d: 0.5, o: 1.5 },
          { at: 6.36, w: 0.72, d: 0.42, o: 1.46 },
        ], { sides: 20, square: 4.5, along: 'z', smooth: 1, crease: 1 }),
        red,
        undefined,
        PAINT,
      ),
      box(1.25, 0.95, 0.12, STEEL, at(0, 1.45, 6.38), CHROME),
      ...[-0.45, -0.27, -0.09, 0.09, 0.27, 0.45].map((x) => box(0.05, 0.8, 0.05, 0x3a3a48, at(x, 1.45, 6.44), SATIN, 0.01)),
      box(2.4, 0.3, 0.2, STEEL, at(0, 0.72, 6.4), CHROME),
      ...lamps(0.94, 1.3, 6.28, 0.16, HEADLIGHT),
      ...[-0.6, -0.3, 0, 0.3, 0.6].map((x) => painted(ball(0.06, 6), AMBER, at(x, 3.1, 4.4), LIT)),
      ...bothSides((s) => [
        bar([s * 1.16, 1.1, 2.7], [s * 1.16, 3.7, 2.7], 0.1, STEEL, CHROME, 0.1, 10), // exhausts
        bar([s * 1.16, 1.5, 2.7], [s * 1.16, 2.7, 2.7], 0.14, STEEL, CHROME, 0.14, 10),
        painted(new THREE.CapsuleGeometry(0.28, 0.7, 4, 12), STEEL, at(s * 0.98, 0.78, 4.45, Math.PI / 2), CHROME), // fuel tanks
        painted(ball(0.66, 14), red, at(s, 0.82, 5.6, 0, 0, 0, 0.34, 0.8, 1.1), PAINT),
        bar([s * 1.15, 2.35, 4.65], [s * 1.28, 2.45, 4.8], 0.025, STEEL, CHROME),
        box(0.06, 0.42, 0.2, STEEL, at(s * 1.28, 2.6, 4.8), CHROME, 0.03),
        ...[-5.6, -4.4, 2.4, 3.4].flatMap((z) => wheel(s * 1.28, 0.52, z, 0.52, 0.42, STEEL, 0)),
        ...wheel(s * 1.25, 0.52, 5.6, 0.52, 0.34, STEEL, 0),
      ]),
    ]),
    0,
    1.7,
  );
}
