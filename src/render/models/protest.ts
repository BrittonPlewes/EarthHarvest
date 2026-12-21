import * as THREE from 'three';
import { PROTEST } from '../../config/protest';
import { at, merged, painted } from '../geometry';
import { MATTE, PAINT, SATIN } from '../modelMaterial';
import { bar, roundBox } from './shapes';

type Geo = THREE.BufferGeometry;

/** A plywood stage with a backdrop on a frame of scaffolding. The banner and signs on it are drawn by the protest view. Faces +z. */
export function rallyStage(): Geo {
  const { halfWidth: w, depth: d, height: h } = PROTEST.stage;
  const steel = 0x8a909c;
  const parts: Geo[] = [
    // The platform and its dark skirt.
    painted(roundBox(w * 2, 0.12, d, 0.04), 0x9a7a52, at(0, h - 0.06, d / 2), SATIN),
    painted(roundBox(w * 2 - 0.1, h + 0.2, d - 0.1, 0.03), 0x22232c, at(0, (h - 0.2) / 2, d / 2), MATTE),
    // Steps at the front, to one side.
    ...[0, 1, 2].map((k) => painted(roundBox(1.6, (h * (k + 1)) / 4, 0.45, 0.02), 0x6b5a44, at(w - 1.4, (h * (k + 1)) / 8, d + 0.2 + (2 - k) * 0.42), SATIN)),
    // The backdrop: black cloth on scaffolding.
    painted(roundBox(w * 2 - 0.3, 3.8, 0.08, 0.02), 0x1a1b24, at(0, h + 2.1, 0.25), MATTE),
    ...[-w, w].flatMap((x) => [bar([x, 0, 0.25], [x, h + 4.4, 0.25], 0.07, steel, PAINT), bar([x, 0, 0.25], [x * 0.8, h + 2, 0.25], 0.035, steel, PAINT)]),
    bar([-w, h + 4.2, 0.25], [w, h + 4.2, 0.25], 0.07, steel, PAINT),
    // Loudspeakers at the front corners.
    ...[-1, 1].flatMap((s) => [
      painted(roundBox(0.9, 1.5, 0.8, 0.06), 0x16171e, at(s * (w - 0.6), h + 0.75, d - 0.6), SATIN),
      ...[0.35, 1.05].map((y) => painted(new THREE.CylinderGeometry(0.28, 0.28, 0.04, 16), 0x3a3c48, at(s * (w - 0.6), h + y, d - 0.19, Math.PI / 2), SATIN)),
    ]),
  ];
  return merged(parts);
}
