import * as THREE from 'three';
import { at, merged, painted } from '../geometry';
import { NEON, PAINT } from '../modelMaterial';
import { bar, loft, roundBox } from './shapes';

type Geo = THREE.BufferGeometry;

/** A tall pole with a bank of lamps on top, facing +z. */
export function floodlight(): Geo {
  const grey = 0x7a8090;
  return merged([
    painted(loft([{ at: 0, w: 0.4, d: 0.4 }, { at: 0.5, w: 0.32, d: 0.32 }, { at: 0.65, w: 0.18, d: 0.18 }], { sides: 10, square: 4 }), 0xb9b4c6),
    bar([0, 0.5, 0], [0, 10.2, 0], 0.15, grey, PAINT, 0.1, 10),
    ...[0, 1].map((r) => bar([-1.3, 10 + r * 0.8, 0.1], [1.3, 10 + r * 0.8, 0.1], 0.05, grey, PAINT)),
    ...[-1.3, 1.3].map((x) => bar([x, 9.9, 0.1], [x, 10.9, 0.1], 0.05, grey, PAINT)),
    ...[0, 1].flatMap((r) =>
      [-0.9, -0.3, 0.3, 0.9].flatMap((x) => [
        painted(roundBox(0.5, 0.5, 0.28, 0.06), 0x525a6b, at(x, 10 + r * 0.8, 0.3, -0.35, 0, 0), PAINT),
        painted(roundBox(0.4, 0.4, 0.05, 0.03), 0xfff6dc, at(x, 10 + r * 0.8 - 0.06, 0.45, -0.35, 0, 0), NEON),
      ]),
    ),
  ]);
}
