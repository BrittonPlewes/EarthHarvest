import { ARCH } from '../config/terrain';
import { SHIP } from '../config/ship';
import { clamp, clamp01, lerp, type Vec2, type Vec3 } from '../core/math';
import { createRng } from '../core/rng';

/** A ball of rock. Enough of them in a row make an arch. */
export interface Bead extends Vec3 {
  r: number;
}
export interface Arch extends Vec2 {
  radius: number;
  height: number;
  base: number;
  top: number;
  /** From deep under one foot, over the top, to deep under the other. Flying, sight and bullets use these. */
  beads: readonly Bead[];
  /** Where the legs stand. */
  feet: readonly (Vec2 & { radius: number })[];
  /** Horizontal direction across the arch. */
  across: Vec2;
}

export function createArch(spot: Vec2 & { radius: number; yaw: number }, base: number): Arch {
  const rng = createRng(Math.round(spot.x * 977) ^ Math.imul(Math.round(spot.z * 991), 668265263));
  const along = { x: Math.sin(spot.yaw), z: Math.cos(spot.yaw) };
  const legs = [rng.range(...ARCH.legs), rng.range(...ARCH.legs)] as const;
  const thin = rng.range(...ARCH.thin);
  const reach = spot.radius - ARCH.legs[1] - 1;
  const rise = SHIP.altitude + ARCH.headroom + thin;
  // Points along the curve first, then spread evenly.
  const path: { out: number; up: number }[] = [{ out: -reach, up: -ARCH.sunk }];
  for (let i = 0; i <= 160; i++) {
    const a = Math.PI * (1 - i / 160);
    const bend = (v: number): number => Math.sign(v) * Math.abs(v) ** (2 / ARCH.squareness);
    path.push({ out: bend(Math.cos(a)) * reach, up: bend(Math.max(0, Math.sin(a))) * rise });
  }
  path.push({ out: reach, up: -ARCH.sunk });
  const lengths = [0];
  for (let i = 1; i < path.length; i++) {
    lengths.push(lengths[i - 1]! + Math.hypot(path[i]!.out - path[i - 1]!.out, path[i]!.up - path[i - 1]!.up));
  }
  const total = lengths.at(-1)!;
  const lumps = [5, 9, 14].map((k) => ({ k, size: ARCH.lumps / Math.sqrt(k / 5), phase: rng.range(0, Math.PI * 2) }));
  const thinnestAt = rng.range(0.42, 0.58);
  const beads = Array.from({ length: ARCH.beads }, (_, i) => {
    const t = i / (ARCH.beads - 1);
    let k = 1;
    while (k < lengths.length - 1 && lengths[k]! < t * total) k++;
    const f = clamp01((t * total - lengths[k - 1]!) / (lengths[k]! - lengths[k - 1]! || 1));
    const out = lerp(path[k - 1]!.out, path[k]!.out, f);
    const up = lerp(path[k - 1]!.up, path[k]!.up, f);
    // Thinnest near the middle, and wider again right above the ground.
    const fromThin = t < thinnestAt ? 1 - t / thinnestAt : (t - thinnestAt) / (1 - thinnestAt);
    const leg = legs[t < thinnestAt ? 0 : 1];
    const r = lerp(thin, leg, clamp01(fromThin * 1.25) ** 1.5) * (1 + 0.3 * clamp01(1 - up / 2.5));
    // Lumps thicken it outward, so the opening keeps its height.
    const lump = lumps.reduce((sum, w) => sum + (Math.sin(t * w.k * Math.PI + w.phase) + 1) * 0.5 * w.size, 0) * r;
    const lift = up > 3 ? lump : 0;
    return { x: spot.x + along.x * (out + Math.sign(out) * Math.abs(out / reach) * lift * 0.5), y: base + up + lift * clamp01(up / rise), z: spot.z + along.z * (out + Math.sign(out) * Math.abs(out / reach) * lift * 0.5), r: r + lift };
  });
  const ends = [beads[0]!, beads.at(-1)!];
  const top = Math.max(...beads.map((b) => b.y + b.r));
  return {
    x: spot.x,
    z: spot.z,
    radius: spot.radius,
    height: top - base,
    base,
    top,
    beads,
    feet: ends.map((b) => ({ x: b.x, z: b.z, radius: b.r })),
    across: { x: along.z, z: -along.x },
  };
}

/** Corners of a tube around the beads, ring by ring. `direction` is how the surface faces there. */
export function archRing(arch: Arch, i: number, sides: number): { point: Vec3; direction: Vec3 }[] {
  const { beads, across } = arch;
  const b = beads[i]!;
  const before = beads[Math.max(0, i - 1)]!;
  const after = beads[Math.min(beads.length - 1, i + 1)]!;
  const length = Math.hypot(after.x - before.x, after.y - before.y, after.z - before.z);
  const t = { x: (after.x - before.x) / length, y: (after.y - before.y) / length, z: (after.z - before.z) / length };
  // Outward, in the plane of the arch.
  const n = { x: -across.z * t.y, y: across.z * t.x - across.x * t.z, z: across.x * t.y };
  return Array.from({ length: sides }, (_, k) => {
    const a = (k / sides) * Math.PI * 2;
    const c = Math.cos(a);
    const s = Math.sin(a);
    const direction = { x: n.x * c + across.x * s, y: n.y * c, z: n.z * c + across.z * s };
    return { point: { x: b.x + direction.x * b.r, y: b.y + direction.y * b.r, z: b.z + direction.z * b.r }, direction };
  });
}

/** Triangles joining rings of `sides` corners each. Both ends stay open, deep underground. */
export function ringIndices(rings: number, sides: number): number[] {
  const indices: number[] = [];
  for (let ring = 0; ring < rings - 1; ring++) {
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides;
      const at = ring * sides;
      indices.push(at + i, at + j, at + sides + j, at + i, at + sides + j, at + sides + i);
    }
  }
  return indices;
}

/** The shell that physics uses. */
export function archSolid(arch: Arch): { vertices: Float32Array; indices: Uint32Array } {
  const points = arch.beads.flatMap((_, i) => archRing(arch, i, ARCH.solidSides).map((c) => c.point));
  return {
    vertices: new Float32Array(points.flatMap((p) => [p.x, p.y, p.z])),
    indices: new Uint32Array(ringIndices(arch.beads.length, ARCH.solidSides)),
  };
}

export const isInArch = (arch: Arch, p: Vec3): boolean =>
  p.y < arch.top &&
  Math.hypot(p.x - arch.x, p.z - arch.z) < arch.radius + 1 &&
  arch.beads.some((b) => Math.hypot(p.x - b.x, p.y - b.y, p.z - b.z) < b.r);

/** Whether a straight line passes through the rock of an arch, made thicker by `pad`. */
export function lineHitsArch(arch: Arch, a: Vec3, b: Vec3, pad = 0): boolean {
  const d = { x: b.x - a.x, y: b.y - a.y, z: b.z - a.z };
  const square = d.x * d.x + d.y * d.y + d.z * d.z || 1;
  const gap = (p: Vec3): number => {
    const t = clamp(((p.x - a.x) * d.x + (p.y - a.y) * d.y + (p.z - a.z) * d.z) / square, 0, 1);
    return Math.hypot(a.x + d.x * t - p.x, a.y + d.y * t - p.y, a.z + d.z * t - p.z);
  };
  const middle = { x: arch.x, y: arch.base + arch.height / 2, z: arch.z };
  if (gap(middle) > Math.hypot(arch.radius, arch.height / 2) + 1 + pad) return false;
  return arch.beads.some((bead) => gap(bead) < bead.r + pad);
}
