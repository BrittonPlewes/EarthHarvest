import * as THREE from 'three';
import { at, merged, painted } from '../geometry';
import { CHROME, LIT, NEON, PAINT, SATIN } from '../modelMaterial';
import { bar, loft, roundBox } from './shapes';

type Geo = THREE.BufferGeometry;
const HULL = 0x767fae;
const DARK = 0x3a4064;
const PALE = 0xa9b2dc;
const CYAN = 0x6be3ff;
const AMBER = 0xffa53c;

/** A piece of the low wall inside the mothership: a rounded sill with a strip of light. */
export function bulkhead(): Geo {
  return merged([
    painted(roundBox(7.4, 1.9, 1.3, 0.3, 2), HULL, at(0, 0.95, 0), PAINT),
    painted(roundBox(7.5, 0.5, 1.7, 0.2, 2), DARK, at(0, 0.25, 0), SATIN),
    painted(roundBox(7.4, 0.7, 0.8, 0.25, 2), PALE, at(0, 2.2, 0), PAINT),
    ...[-1, 1].map((s) => painted(new THREE.BoxGeometry(6.6, 0.16, 0.06), CYAN, at(0, 1.45, s * 0.66), NEON)),
    ...[-2.4, 0, 2.4].flatMap((x) => [-1, 1].map((s) => painted(roundBox(0.35, 1.5, 0.2, 0.08), DARK, at(x, 0.95, s * 0.66), SATIN))),
  ]);
}

/** A piece of the outer hull. Low, so it hides nobody. */
export function hullPlate(): Geo {
  return merged([
    painted(roundBox(10.6, 1.8, 2, 0.4, 2), HULL, at(0, 0.7, 0.4), PAINT),
    painted(roundBox(10.6, 0.8, 1.2, 0.3, 2), PALE, at(0, 1.8, 0.2), PAINT),
    painted(new THREE.BoxGeometry(9, 0.12, 0.06), 0x8d7bff, at(0, 1.1, -0.62), NEON),
    ...[-3.6, 0, 3.6].map((x) => painted(roundBox(0.6, 2.2, 2.3, 0.2), DARK, at(x, 0.95, 0.4), SATIN)),
  ]);
}

/** The frame of an airlock. The doors themselves are drawn in `deckView.ts`. */
export function airlock(): Geo {
  const parts: Geo[] = [painted(roundBox(10, 0.3, 3, 0.1), DARK, at(0, 0.1, 0.2), SATIN)];
  for (const s of [-1, 1]) {
    parts.push(
      painted(roundBox(1.3, 5.2, 2.2, 0.4, 2), HULL, at(s * 4.3, 2.6, 0.2), PAINT),
      painted(roundBox(0.5, 4.2, 0.2, 0.1), AMBER, at(s * 4.3, 2.5, -0.95), LIT),
      painted(roundBox(1.7, 0.9, 2.6, 0.3, 2), DARK, at(s * 4.3, 0.45, 0.2), SATIN),
      bar([s * 4.3, 5, 0.2], [s * 4.3, 6.3, 0.2], 0.12, PALE, CHROME),
    );
  }
  parts.push(painted(roundBox(9.4, 0.8, 1.7, 0.35, 2), PALE, at(0, 5.3, 0.2), PAINT));
  // A sign that no earthling can read, but everyone understands: this way out.
  for (const x of [-0.9, 0, 0.9]) parts.push(painted(new THREE.ConeGeometry(0.28, 0.5, 3), 0x9dffb0, at(x, 5.35, -0.72, -Math.PI / 2), NEON));
  return merged(parts);
}

/** A tall power column, which the ship has to fly around. */
export function pylon(): Geo {
  const parts: Geo[] = [
    painted(loft([{ at: 0, w: 1.9, d: 1.9 }, { at: 1.2, w: 1.7, d: 1.7 }, { at: 2, w: 1.15, d: 1.15 }, { at: 15.5, w: 1.05, d: 1.05 }, { at: 16.4, w: 1.6, d: 1.6 }, { at: 18, w: 1.2, d: 1.2 }], { sides: 18 }), HULL, undefined, PAINT),
  ];
  for (let i = 0; i < 5; i++) parts.push(painted(new THREE.TorusGeometry(1.25, 0.17, 8, 24), i % 2 ? CYAN : 0xa07bff, at(0, 3.5 + i * 2.6, 0, Math.PI / 2), NEON));
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4;
    parts.push(bar([Math.sin(a) * 1.35, 1.2, Math.cos(a) * 1.35], [Math.sin(a) * 1.35, 16, Math.cos(a) * 1.35], 0.14, DARK, SATIN));
  }
  return merged(parts);
}
