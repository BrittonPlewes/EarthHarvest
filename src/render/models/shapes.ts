import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { lerp } from '../../core/math';
import { at, painted, type Paint } from '../geometry';
import { CHROME, MATTE, type Finish } from '../modelMaterial';

export type Point = readonly [number, number, number];
type Geo = THREE.BufferGeometry;

/** A slice through a shape: where it is along the shape, half its width and depth, and how far it's off the middle. */
export interface Section {
  at: number;
  w: number;
  d: number;
  /** Shift sideways (x) and in the other direction across the shape. */
  x?: number;
  o?: number;
}

interface LoftOptions {
  /** Corners around each slice. */
  sides?: number;
  /** 2 = oval. Higher gets closer to a rectangle with rounded corners. */
  square?: number;
  /** Along z, `d` is half the height. Otherwise it stands upright and `d` is half the length. */
  along?: 'y' | 'z';
  /** Extra slices between the given ones, following a smooth curve. */
  smooth?: number;
  /** Edges sharper than this stay sharp, in radians. */
  crease?: number;
  /** Changes the width in each direction, for folds and ribs. `t` runs from 0 to 1 along the shape. */
  ripple?: (angle: number, t: number) => number;
}

const curve = (a: number, b: number, c: number, d: number, t: number): number =>
  b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));

/** Skin stretched over a row of slices, closed at both ends. Most smooth shapes are made with this. */
export function loft(given: readonly Section[], options: LoftOptions = {}): Geo {
  const { sides = 14, square = 2, along = 'y', smooth = 0, crease = 0.8, ripple } = options;
  const slices: Required<Section>[] = [];
  given.forEach((s, i) => {
    const next = given[i + 1];
    for (let k = 0; k <= (next ? smooth : 0); k++) {
      const t = k / (smooth + 1);
      const mix = (get: (s: Section) => number): number =>
        next ? curve(get(given[i - 1] ?? s), get(s), get(next), get(given[i + 2] ?? next), t) : get(s);
      slices.push({
        at: next ? lerp(s.at, next.at, t) : s.at,
        w: Math.max(0.001, mix((q) => q.w)),
        d: Math.max(0.001, mix((q) => q.d)),
        x: mix((q) => q.x ?? 0),
        o: mix((q) => q.o ?? 0),
      });
    }
  });
  const positions: number[] = [];
  const push = (u: number, v: number, t: number): void => void (along === 'y' ? positions.push(u, t, v) : positions.push(u, v, t));
  const bend = (v: number): number => Math.sign(v) * Math.abs(v) ** (2 / square);
  slices.forEach((s, i) => {
    for (let k = 0; k < sides; k++) {
      // Half a step around, so that rectangles get flat sides and not a corner in the middle.
      const a = ((k + 0.5) / sides) * Math.PI * 2;
      const r = ripple ? ripple(a, i / (slices.length - 1)) : 1;
      push(s.x + bend(Math.cos(a)) * s.w * r, s.o + bend(Math.sin(a)) * s.d * r, s.at);
    }
  });
  const first = slices[0]!;
  const last = slices.at(-1)!;
  push(first.x, first.o, first.at);
  push(last.x, last.o, last.at);
  const index: number[] = [];
  const triangle = (a: number, b: number, c: number): void => void (along === 'y' ? index.push(a, b, c) : index.push(a, c, b));
  const end = slices.length * sides;
  for (let k = 0; k < sides; k++) {
    const j = (k + 1) % sides;
    for (let i = 0; i < slices.length - 1; i++) {
      const a = i * sides;
      triangle(a + k, a + sides + k, a + j);
      triangle(a + j, a + sides + k, a + sides + j);
    }
    triangle(end, k, j);
    triangle(end + 1, end - sides + j, end - sides + k);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setIndex(index);
  const out = toCreasedNormals(g, crease);
  g.dispose();
  return out;
}

/** A box with rounded edges. */
export const roundBox = (w: number, h: number, d: number, r = 0.08, segments = 1): Geo =>
  new RoundedBoxGeometry(w, h, d, segments, Math.min(r, w / 2.01, h / 2.01, d / 2.01));

export const ball = (r: number, sides = 10): Geo => new THREE.SphereGeometry(r, sides, Math.ceil(sides * 0.7));

/** A round bar between two points. */
export function bar(from: Point, to: Point, r: number, paint: Paint, finish: Finish = MATTE, r2 = r, sides = 7): Geo {
  const a = new THREE.Vector3(...from);
  const way = new THREE.Vector3(...to).sub(a);
  const length = way.length();
  const turn = new THREE.Quaternion().setFromUnitVectors(THREE.Object3D.DEFAULT_UP, way.normalize());
  const place = new THREE.Matrix4().compose(a.addScaledVector(way, length / 2), turn, new THREE.Vector3(1, 1, 1));
  return painted(new THREE.CylinderGeometry(r2, r, length, sides), paint, place, finish);
}

/** A round bar that bends along a row of points. */
export const hose = (points: readonly Point[], r: number, paint: Paint, finish: Finish = MATTE, steps = 12): Geo =>
  painted(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))), steps, r, 6), paint, undefined, finish);

/** A disc facing sideways: -1 = left, 1 = right. */
export const sideways = (x: number, y: number, z: number, side: number, scale = 1): THREE.Matrix4 =>
  at(x, y, z, 0, 0, (-side * Math.PI) / 2, scale);

/** A tire with a hubcap, plus the dark arch above it. `x` is the outside of the tire. */
export function wheel(x: number, y: number, z: number, r: number, width: number, hub: number, arch = r * 1.2): Geo[] {
  const side = Math.sign(x);
  const tire = new THREE.LatheGeometry(
    [[0, -width], [r * 0.86, -width], [r, -width * 0.75], [r, -width * 0.2], [r * 0.88, 0], [r * 0.62, 0], [r * 0.58, -0.05], [0, -0.05]]
      .map(([px, py]) => new THREE.Vector2(px, py)),
    18,
  );
  const creased = toCreasedNormals(tire, 0.6);
  tire.dispose();
  const parts = [
    painted(creased, 0x221c28, sideways(x, y, z, side)),
    painted(new THREE.SphereGeometry(r * 0.56, 12, 3, 0, Math.PI * 2, 0, Math.PI / 2), hub, sideways(x - side * 0.05, y, z, side).scale(new THREE.Vector3(1, 0.22, 1)), CHROME),
  ];
  if (arch > 0) parts.push(painted(new THREE.CylinderGeometry(arch, arch, width * 1.2, 18), 0x17131c, sideways(x - side * width * 0.64, y + r * 0.06, z, side)));
  return parts;
}

/** A flat drawing of round petals, facing up. */
export function flower(place: THREE.Matrix4, petal: number, heart: number, size = 1): Geo[] {
  const petals = [0, 1, 2, 3, 4].map((i) => {
    const a = (i / 5) * Math.PI * 2;
    return painted(new THREE.CylinderGeometry(0.2 * size, 0.2 * size, 0.04, 10), petal, at(Math.cos(a) * 0.24 * size, 0, Math.sin(a) * 0.24 * size).premultiply(place));
  });
  return [...petals, painted(new THREE.CylinderGeometry(0.15 * size, 0.15 * size, 0.08, 10), heart, place)];
}
