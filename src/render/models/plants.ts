import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { createRng } from '../../core/rng';
import { at, merged, painted } from '../geometry';
import { fractal } from '../noise';
import { bar, loft } from './shapes';

type Geo = THREE.BufferGeometry;

const TURN = Math.PI * 2;

/** A lumpy ball of leaves, darker underneath, with loose leaves sticking out all over it. */
function foliage(seed: number, light: number, dark: number, place: THREE.Matrix4, leaves: number, detail = 3): Geo {
  const smooth = new THREE.IcosahedronGeometry(1, detail);
  smooth.deleteAttribute('uv');
  smooth.deleteAttribute('normal');
  const g = mergeVertices(smooth);
  smooth.dispose();
  const lump = (p: THREE.Vector3): number => 0.74 + fractal(p.x * 2.1 + 5, p.y * 2.1 + 5, 3, p.z * 2.1 + seed * 11) * 0.54;
  const position = g.getAttribute('position');
  const p = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) {
    p.fromBufferAttribute(position, i);
    p.multiplyScalar(lump(p));
    position.setXYZ(i, p.x, p.y, p.z);
  }
  g.computeVertexNormals();

  const rng = createRng(seed);
  const points: number[] = [];
  const normals: number[] = [];
  const [out, side, up] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  for (let i = 0; i < leaves; i++) {
    const y = rng.range(-0.5, 1);
    const a = rng.range(0, TURN);
    out.set(Math.cos(a) * Math.sqrt(1 - y * y), y, Math.sin(a) * Math.sqrt(1 - y * y));
    side.set(rng.range(-1, 1), rng.range(-1, 1), rng.range(-1, 1)).cross(out).normalize();
    up.crossVectors(out, side).addScaledVector(out, 0.5);
    const size = rng.range(0.1, 0.18);
    p.copy(out).multiplyScalar(lump(out) * 0.98);
    const corner = (s: number, u: number): number[] => [p.x + (side.x * s + up.x * u) * size, p.y + (side.y * s + up.y * u) * size, p.z + (side.z * s + up.z * u) * size];
    const [from, left, right, tip] = [corner(0, -0.3), corner(-0.6, 0.6), corner(0.6, 0.6), corner(0, 1.4)] as [number[], number[], number[], number[]];
    points.push(...from, ...right, ...left, ...left, ...right, ...tip, ...from, ...left, ...right, ...left, ...tip, ...right);
    for (let k = 0; k < 12; k++) normals.push(out.x, out.y, out.z);
  }
  const loose = new THREE.BufferGeometry();
  loose.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  loose.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));

  // Colored corner by corner, so the crown has no visible facets.
  const [a, b, c] = [new THREE.Color(dark), new THREE.Color(light), new THREE.Color()];
  return merged(
    [painted(g, 0xffffff), painted(loose, 0xffffff)].map((part, n) => {
      const [at_, colors] = [part.getAttribute('position'), part.getAttribute('color')];
      for (let i = 0; i < at_.count; i++) {
        const [x, y, z] = [at_.getX(i), at_.getY(i), at_.getZ(i)];
        const tone = y * 0.5 + 0.45 + (fractal(x * 4 + 9, z * 4 + 9, 2, y * 4 + seed) - 0.5) * 0.9 + n * 0.12;
        c.copy(a).lerp(b, Math.min(1, Math.max(0, tone))).toArray(colors.array, i * 3);
      }
      return part;
    }),
  ).applyMatrix4(place);
}

/** A broad tree with a round crown. Grows from y = 0. Simpler ones are for woods that are never seen up close. */
export const oak = (simple = false): Geo =>
  merged([
    painted(loft([{ at: -0.5, w: 0.5, d: 0.5 }, { at: 0.2, w: 0.32, d: 0.32 }, { at: 1.6, w: 0.24, d: 0.24 }, { at: 3, w: 0.2, d: 0.2, x: 0.1 }], { sides: 9, smooth: 1 }), 0x6f5240),
    bar([0.02, 1.6, 0], [1.2, 2.8, 0.3], 0.12, 0x6f5240, undefined, 0.07, 6),
    foliage(1, 0x86b24a, 0x3f6f35, at(0, 4.1, 0, 0, 0.4, 0, 2.2, 1.8, 2.15), simple ? 34 : 90, simple ? 2 : 3),
    foliage(2, 0x94bd52, 0x47783a, at(1.35, 3.4, 0.5, 0, 1.4, 0, 1.45, 1.2, 1.45), simple ? 12 : 45, 2),
    foliage(3, 0x7fac48, 0x3f6f35, at(-1.2, 3.3, -0.6, 0, 2.2, 0, 1.5, 1.25, 1.45), simple ? 12 : 45, 2),
  ]);

/** A fir: skirts of branches, each smaller than the one below. */
export function pine(): Geo {
  const skirt = (y: number, r: number, h: number, i: number): Geo =>
    painted(
      loft([{ at: 0, w: r * 0.35, d: r * 0.35 }, { at: 0.12, w: r, d: r }, { at: h * 0.5, w: r * 0.56, d: r * 0.56 }, { at: h, w: 0.05, d: 0.05 }], {
        sides: 18,
        crease: 1.1,
        ripple: (a, t) => 1 + 0.13 * Math.cos(a * 9 + i) * (1 - t),
      }),
      (_x, py) => (py < h * 0.3 ? 0x2f6348 : 0x3f7a55),
      at(0, y, 0, 0, i * 1.3, 0),
    );
  return merged([bar([0, -0.4, 0], [0, 2, 0], 0.26, 0x5f4636, undefined, 0.18, 8), ...[[1, 1.9, 2.6], [2.3, 1.6, 2.4], [3.6, 1.25, 2.1], [4.8, 0.85, 1.9]].map(([y, r, h], i) => skirt(y!, r!, h!, i))]);
}

/** Blades of grass, with or without flowers. Seen from afar, so only a few triangles each. */
export function tuft(flowers: number | null): Geo {
  const points: number[] = [];
  for (let i = 0; i < 7; i++) {
    const a = i * 2.4;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const [near, far, h] = [0.06 + (i % 3) * 0.06, 0.24 + (i % 3) * 0.12, 0.34 + ((i * 5) % 4) * 0.07];
    const side = 0.05;
    const base = [[c * near - s * side, -0.05, s * near + c * side], [c * near + s * side, -0.05, s * near - c * side]] as const;
    const tip = [c * far, h, s * far] as const;
    points.push(...base[0], ...base[1], ...tip, ...base[1], ...base[0], ...tip);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  // Facing up like the ground, so the grass blends into it.
  g.setAttribute('normal', new THREE.Float32BufferAttribute(points.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  const parts = [painted(g, 0x8fb355)];
  if (flowers !== null) {
    for (let i = 0; i < 5; i++) {
      const a = i * 2.1 + 0.5;
      const out = 0.12 + (i % 3) * 0.13;
      parts.push(painted(new THREE.OctahedronGeometry(0.075), flowers, at(Math.cos(a) * out, 0.34 + (i % 2) * 0.09, Math.sin(a) * out, 0, a, 0, 1, 0.6, 1)));
    }
  }
  return merged(parts);
}
