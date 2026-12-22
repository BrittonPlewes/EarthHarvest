import * as THREE from 'three';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { at, merged, painted } from '../geometry';
import { CHROME, MATTE, NEON, PAINT, SATIN } from '../modelMaterial';
import { noise } from '../noise';
import { ball, bar, hose, loft, roundBox } from './shapes';

type Geo = THREE.BufferGeometry;
const { PI, sin, cos } = Math;
const BOTH = [-1, 1] as const;

// Like every loose object, each of these fits in a box of half-size 1.

/** A red tank lying on a steel frame, with a filler cap and a warning sign. */
export function fuelTank(): Geo {
  const RED = 0xd8362c;
  const FRAME = 0x3c3a44;
  return merged([
    painted(
      loft([{ at: -1, w: 0.3, d: 0.3 }, { at: -0.92, w: 0.62, d: 0.62 }, { at: -0.78, w: 0.76, d: 0.76 }, { at: -0.2, w: 0.76, d: 0.76 }, { at: 0.2, w: 0.76, d: 0.76 }, { at: 0.78, w: 0.76, d: 0.76 }, { at: 0.92, w: 0.62, d: 0.62 }, { at: 1, w: 0.3, d: 0.3 }], { sides: 22, along: 'z' }),
      (_x, _y, z) => (Math.abs(z) < 0.2 ? 0xf6f1e6 : RED),
      undefined,
      PAINT,
    ),
    ...[-0.55, 0.55].map((z) => painted(new THREE.TorusGeometry(0.78, 0.045, 6, 22), FRAME, at(0, 0, z), SATIN)),
    ...[-0.55, 0.55].flatMap((z) => BOTH.map((s) => bar([s * 0.5, -0.5, z], [s * 0.68, -0.98, z], 0.07, FRAME, SATIN))),
    ...BOTH.map((s) => bar([s * 0.68, -0.96, -0.85], [s * 0.68, -0.96, 0.85], 0.06, FRAME, SATIN)),
    painted(new THREE.CylinderGeometry(0.16, 0.18, 0.2, 14), FRAME, at(0, 0.84, 0.4), SATIN),
    hose([[0, 0.8, -0.45], [0, 1, -0.45], [0.35, 0.95, -0.45], [0.66, 0.5, -0.45]], 0.05, 0x221c28),
    // A flame on a yellow diamond, on both sides.
    ...BOTH.flatMap((s) => [
      painted(roundBox(0.05, 0.42, 0.42, 0.02), 0xffc928, at(s * 0.76, 0, 0, PI / 4, 0, 0), SATIN),
      painted(new THREE.ConeGeometry(0.09, 0.26, 8), 0x2a1d1a, at(s * 0.79, 0.03, 0)),
      painted(ball(0.09, 8), 0x2a1d1a, at(s * 0.79, -0.09, 0)),
    ]),
  ]);
}

/** What the mothership runs on: a glowing core behind bars, between two heavy caps. */
export function canister(): Geo {
  const METAL = 0x59618a;
  return merged([
    painted(new THREE.CylinderGeometry(0.5, 0.5, 1.3, 20), 0xff8a2c, undefined, NEON),
    painted(new THREE.CylinderGeometry(0.53, 0.53, 0.2, 20), 0xfff0a0, undefined, NEON),
    ...BOTH.flatMap((s) => [
      painted(loft([{ at: 0, w: 0.7, d: 0.7 }, { at: 0.22, w: 0.74, d: 0.74 }, { at: 0.36, w: 0.5, d: 0.5 }], { sides: 20, smooth: 1 }), METAL, at(0, s * 0.62, 0, s < 0 ? PI : 0), PAINT),
      painted(new THREE.TorusGeometry(0.73, 0.05, 6, 24), 0xffc928, at(0, s * 0.74, 0, PI / 2), SATIN),
    ]),
    ...[0, 1, 2, 3, 4].map((i) => bar([sin((i / 5) * 2 * PI) * 0.64, -0.66, cos((i / 5) * 2 * PI) * 0.64], [sin((i / 5) * 2 * PI) * 0.64, 0.66, cos((i / 5) * 2 * PI) * 0.64], 0.06, METAL, CHROME)),
  ]);
}

/** A ribbed plastic tank that has seen better days, dripping from its lid. */
export function septicTank(): Geo {
  const HULL = 0x6f7a3a;
  const SLUDGE = 0x8fae2c;
  return merged([
    painted(
      loft([{ at: -0.95, w: 0.7, d: 0.6 }, { at: -0.8, w: 0.95, d: 0.85 }, { at: 0.35, w: 0.95, d: 0.85 }, { at: 0.6, w: 0.75, d: 0.65 }, { at: 0.68, w: 0.4, d: 0.4 }], { sides: 24, square: 3, smooth: 2 }),
      HULL,
      undefined,
      SATIN,
    ),
    ...[-0.6, -0.2, 0.2].map((y) => painted(loft([{ at: y - 0.07, w: 0.95, d: 0.85 }, { at: y, w: 1, d: 0.9 }, { at: y + 0.07, w: 0.95, d: 0.85 }], { sides: 24, square: 3 }), 0x5d6730, undefined, SATIN)),
    painted(new THREE.CylinderGeometry(0.4, 0.44, 0.2, 18), 0x2f3327, at(0, 0.74, 0), SATIN),
    painted(new THREE.CylinderGeometry(0.46, 0.46, 0.08, 18), 0x444a38, at(0.03, 0.88, 0, 0, 0, 0.07), SATIN),
    // What wants to get out.
    painted(ball(0.3, 12), SLUDGE, at(0.3, 0.72, 0.15, 0, 0, 0, 1, 0.6, 1), PAINT),
    ...[[0.62, 0.35, 0.5, 0.45], [0.8, 0.1, 0.35, 0.6], [0.35, 0.3, 0.72, 0.5]].map(([x, y, z, long]) => painted(ball(0.12, 8), SLUDGE, at(x!, y!, z!, 0, 0, 0, 1, long! * 5, 1), PAINT)),
    hose([[-0.5, 0.5, 0.2], [-0.85, 0.75, 0.3], [-0.98, 0.3, 0.4], [-0.92, -0.2, 0.4]], 0.09, 0x2f3327, SATIN),
  ]);
}

/** A dark, pitted rock with glowing cracks. */
export function meteorite(): Geo {
  const g = new THREE.IcosahedronGeometry(0.92, 5);
  const p = g.getAttribute('position');
  const v = new THREE.Vector3();
  const lumps = (x: number, y: number, z: number): number => noise(x * 1.7 + 9 + y, z * 1.7 + 5 - y, 11) * 0.6 + noise(x * 4 + y * 2, z * 4 + 3 + y, 23) * 0.4;
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    v.multiplyScalar(0.74 + lumps(v.x, v.y, v.z) * 0.42);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  const shell = painted(toCreasedNormals(g, PI), (x, y, z) => (noise(x * 3 + 7, z * 3 + y * 2, 5) > 0.5 ? 0x3a3040 : 0x4c3f4a), undefined, SATIN);
  // A bright core that shows wherever the shell dips below it.
  const core = painted(new THREE.IcosahedronGeometry(0.865, 4), (x, y, z) => (noise(x * 4, z * 4 + y, 3) > 0.5 ? 0xff9a3c : 0xff5a2a), undefined, NEON);
  return merged([shell, core]);
}

const CYAN = 0x5ff2e0;

/** A dark cube with lines of light. Nobody knows what it hums about. */
export function cube(): Geo {
  const lines: Geo[] = [];
  for (const turn of [0, 1, 2, 3]) {
    const side = at(0, 0, 0, 0, (turn * PI) / 2);
    const line = (w: number, h: number, x: number, y: number): void => void lines.push(painted(new THREE.BoxGeometry(w, h, 0.06), CYAN, at(x, y, 0.78).premultiply(side), NEON));
    line(0.07, 0.7, 0, -0.35);
    line(0.5, 0.07, 0.22, 0);
    line(0.07, 0.45, 0.45, 0.22);
    line(0.4, 0.07, -0.35, 0.35);
    line(0.07, 0.5, -0.53, 0.12);
  }
  return merged([
    painted(roundBox(1.56, 1.56, 1.56, 0.14, 3), 0x2b2740, undefined, CHROME),
    ...lines,
    painted(new THREE.TorusGeometry(0.42, 0.05, 6, 24), CYAN, at(0, 0.79, 0, PI / 2), NEON),
    painted(ball(0.16, 12), 0xd6fffa, at(0, 0.8, 0), NEON),
  ]);
}

/** A glowing ball held by three claws. */
export function orb(): Geo {
  const METAL = 0x8d7bd8;
  return merged([
    painted(ball(0.62, 44), (x, y, z) => (sin(y * 9 + sin(x * 6 + z * 5) * 1.6) > 0.2 ? 0xd77bff : 0x9a4cf0), at(0, 0.14, 0), NEON),
    ...[0, 1, 2].map((i) => {
      const a = (i / 3) * PI * 2;
      const [c, s] = [cos(a), sin(a)];
      return hose([[c * 0.35, -0.92, s * 0.35], [c * 0.82, -0.45, s * 0.82], [c * 0.86, 0.25, s * 0.86], [c * 0.5, 0.8, s * 0.5]], 0.085, METAL, CHROME);
    }),
    painted(new THREE.CylinderGeometry(0.42, 0.6, 0.18, 24), METAL, at(0, -0.9, 0), CHROME),
  ]);
}

/** A small statue of somebody with a big head and big eyes. Clearly a relative. */
export function idol(): Geo {
  const JADE = 0x3fae72;
  const DARK = 0x2b7d52;
  return merged([
    painted(roundBox(1.2, 0.26, 1.1, 0.06, 2), 0x8b8378, at(0, -0.87, 0), MATTE),
    painted(loft([{ at: -0.76, w: 0.46, d: 0.42 }, { at: -0.5, w: 0.5, d: 0.42 }, { at: -0.1, w: 0.3, d: 0.26 }, { at: 0.02, w: 0.16, d: 0.15 }], { smooth: 3, sides: 18 }), JADE, undefined, PAINT),
    painted(ball(0.52, 22), JADE, at(0, 0.42, 0, 0, 0, 0, 1.12, 1, 0.98), PAINT),
    // Crossed legs, and hands on the knees.
    ...BOTH.flatMap((s) => [
      hose([[s * 0.2, -0.62, 0.1], [s * 0.58, -0.64, 0.25], [s * 0.1, -0.68, 0.5]], 0.11, DARK, PAINT),
      hose([[s * 0.28, -0.14, 0], [s * 0.56, -0.36, 0.08], [s * 0.46, -0.52, 0.34]], 0.075, JADE, PAINT),
      painted(ball(0.17, 14), 0xc9ff6a, at(s * 0.24, 0.42, 0.42, 0, 0, s * 0.5, 0.85, 1.35, 0.5), NEON),
      bar([s * 0.14, 0.88, 0], [s * 0.26, 0.98, 0.02], 0.03, DARK, PAINT),
    ]),
    painted(new THREE.TorusGeometry(0.47, 0.05, 6, 26), 0xe8c14a, at(0, 0.66, 0, PI / 2), CHROME),
  ]);
}
