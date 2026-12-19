import { MESA } from '../config/terrain';
import { clamp, lerp, type Vec3 } from '../core/math';
import { createRng } from '../core/rng';
import type { Mesa, MesaSpot } from './terrain';

/** Physics, flying, line of sight and rendering all use this, so the rock is exactly as wide as it looks. */
export interface MesaShape {
  /** Reach of the foot in each direction, as a share of the radius. Directions start at north (+z). */
  outline: Float32Array;
  /** In each direction, the height of the ground at the foot, and of the top of the rubble. */
  foot: Float32Array;
  scree: Float32Array;
  /** Width at the top of the rubble. */
  cliff: number;
  /** From there up to the top: height, and width as a share of the foot. */
  steps: { y: number; share: number }[];
}

const COUNT = MESA.directions;
const TURN = Math.PI * 2;

export function createMesaShape(m: MesaSpot, base: number, isRim: boolean, groundAt: (x: number, z: number) => number): MesaShape {
  // From its own numbers, so shapes don't affect what else is generated.
  const rng = createRng(Math.round(m.x * 977) ^ Math.imul(Math.round(m.z * 991), 668265263) ^ Math.round(m.yaw * 1e6));
  const isSpire = m.height > m.radius * MESA.spire;
  const [narrowest, roundest] = isRim ? MESA.width.rim : isSpire ? MESA.width.spire : MESA.width.mesa;
  const width = rng.range(narrowest, roundest);
  const bulge = isRim ? MESA.bulge.rim : MESA.bulge.mesa;
  const waves = [2, 3, 4, 5, 7].map((k) => ({ k, size: (rng.range(0.3, 1) * bulge) / Math.sqrt(k), phase: rng.range(0, TURN) }));
  const outline = Float32Array.from({ length: COUNT }, (_, i) => {
    const a = (i / COUNT) * TURN;
    const oval = width / Math.hypot(Math.cos(a - m.yaw) * width, Math.sin(a - m.yaw));
    return oval * waves.reduce((r, w) => r + Math.sin(a * w.k + w.phase) * w.size, 1);
  });
  const widest = Math.max(...outline);
  for (let i = 0; i < COUNT; i++) outline[i]! /= widest;

  const top = base + m.height;
  const [least, most] = isSpire ? MESA.scree.spire : MESA.scree.mesa;
  const apron = rng.range(least, most);
  const steepness = MESA.scree.steepness * m.radius;
  const cliff = 1 - apron;
  const lean = rng.range(...MESA.lean);
  const steps: MesaShape['steps'] = [];
  let share = cliff;
  const { shoulder } = MESA;
  const hasShoulder = !isSpire && m.height > shoulder.minHeight && rng.next() < shoulder.chance;
  if (hasShoulder) {
    const y = base + m.height * rng.range(...shoulder.at);
    const inset = rng.range(...shoulder.inset);
    share -= lean / 2;
    steps.push({ y, share });
    share -= inset;
    steps.push({ y: y + inset * steepness, share });
  }
  steps.push({ y: top, share: share - lean / (hasShoulder ? 2 : 1) });

  const foot = new Float32Array(COUNT);
  const scree = new Float32Array(COUNT);
  const highest = base + m.height * (hasShoulder ? 0.42 : 0.7);
  for (let i = 0; i < COUNT; i++) {
    const a = (i / COUNT) * TURN;
    const r = outline[i]! * m.radius;
    const ground = groundAt(m.x + Math.sin(a) * r, m.z + Math.cos(a) * r);
    scree[i] = Math.min(ground + apron * steepness, highest);
    foot[i] = Math.min(ground, scree[i]! - 0.3);
  }
  return { outline, foot, scree, cliff, steps };
}

/** Reads one of the round tables at any angle. */
export function around(table: Float32Array, angle: number): number {
  const at = (((angle / TURN) % 1) + 1) * COUNT;
  const i = Math.floor(at);
  return lerp(table[i % COUNT]!, table[(i + 1) % COUNT]!, at - i);
}

/** Width in one direction at some height, as a share of the width at the foot. */
export function shareAt({ foot, scree, cliff, steps }: MesaShape, angle: number, y: number): number {
  const low = around(foot, angle);
  if (y <= low) return 1;
  let from = { y: around(scree, angle), share: cliff };
  if (y < from.y) return lerp(1, cliff, (y - low) / (from.y - low));
  for (const step of steps) {
    if (y < step.y) return lerp(from.share, step.share, (y - from.y) / (step.y - from.y));
    from = step;
  }
  return from.share;
}

/** Distance from the middle to the surface, in one direction at some height. */
export const mesaRadiusAt = (m: Mesa, angle: number, y: number): number =>
  m.radius * around(m.shape.outline, angle) * shareAt(m.shape, angle, y);

/** Height of the rock's surface at a distance from the middle, or null beside the rock. */
export function mesaHeightAt(m: Mesa, angle: number, distance: number): number | null {
  const { outline, foot, scree, cliff, steps } = m.shape;
  const share = distance / (m.radius * around(outline, angle));
  if (share > 1) return null;
  let from = { y: around(foot, angle), share: 1 };
  for (const step of [{ y: around(scree, angle), share: cliff }, ...steps]) {
    if (share > step.share) return lerp(step.y, from.y, clamp((share - step.share) / (from.share - step.share), 0, 1));
    from = step;
  }
  return m.top;
}

/** A closed shell for physics. */
export function mesaSolid(m: Mesa): { vertices: Float32Array; indices: Uint32Array } {
  const { shape } = m;
  const n = MESA.solidSides;
  const rings = shape.steps.length + 3;
  const points: Vec3[] = [];
  for (let ring = 0; ring < rings; ring++) {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TURN;
      const foot = around(shape.foot, a);
      const step = shape.steps[ring - 3];
      const y = step?.y ?? [foot - MESA.sunk, foot, around(shape.scree, a)][ring]!;
      const r = m.radius * around(shape.outline, a) * (step?.share ?? (ring === 2 ? shape.cliff : 1));
      points.push({ x: m.x + Math.sin(a) * r, y, z: m.z + Math.cos(a) * r });
    }
  }
  const bottom = points.push({ x: m.x, y: m.base - MESA.sunk, z: m.z }) - 1;
  const top = points.push({ x: m.x, y: m.top, z: m.z }) - 1;
  const indices: number[] = [];
  const last = (rings - 1) * n;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    for (let at = 0; at < last; at += n) indices.push(at + i, at + j, at + n + j, at + i, at + n + j, at + n + i);
    indices.push(bottom, j, i, top, last + i, last + j);
  }
  return { vertices: new Float32Array(points.flatMap((p) => [p.x, p.y, p.z])), indices: new Uint32Array(indices) };
}
