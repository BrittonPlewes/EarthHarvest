import { ROAD } from '../config/road';
import { MESA, TERRAIN } from '../config/terrain';
import { clamp, clamp01, dist2d, lerp, type Vec2, type Vec3 } from '../core/math';
import { createRng } from '../core/rng';
import { nearestOnRoad, type Road } from './road';

export interface MesaSpot extends Vec2 {
  radius: number;
  height: number;
  yaw: number;
}
export interface Mesa extends MesaSpot {
  /** Ground height at its middle, and the height of its flat top. */
  base: number;
  top: number;
}

/** The ground as a grid of heights, shared by physics and rendering so both match exactly. */
export interface HeightGrid {
  /** Tiles per side. There is one more row and column of heights than tiles. */
  tiles: number;
  /** Distance from the middle to the edge. */
  extent: number;
  /** Row by row: index = row (z) * (tiles + 1) + column (x). */
  heights: Float32Array;
}

const smooth = (t: number): number => t * t * (3 - 2 * t);

/** Smooth random hills between 0 and 1. */
function createNoise(seed: number, spacing: number): (x: number, z: number) => number {
  const corner = (ix: number, iz: number): number =>
    createRng(seed ^ Math.imul(ix, 374761393) ^ Math.imul(iz, 668265263)).next();
  return (x, z) => {
    const gx = x / spacing;
    const gz = z / spacing;
    const ix = Math.floor(gx);
    const iz = Math.floor(gz);
    const fx = smooth(gx - ix);
    const fz = smooth(gz - iz);
    return lerp(
      lerp(corner(ix, iz), corner(ix + 1, iz), fx),
      lerp(corner(ix, iz + 1), corner(ix + 1, iz + 1), fx),
      fz,
    );
  };
}

function buildGrid(halfSize: number, seed: number, flats: readonly (Vec2 & { radius: number })[], road: Road | null): HeightGrid {
  const hills = createNoise(seed, TERRAIN.hills.spacing);
  const bumps = createNoise(seed ^ 0x5bd1e995, TERRAIN.bumps.spacing);
  const raw = (x: number, z: number): number =>
    hills(x, z) * TERRAIN.hills.height + bumps(x, z) * TERRAIN.bumps.height;
  const levels = flats.map((f) => ({ ...f, y: raw(f.x, f.z) }));

  const tiles = Math.ceil(((halfSize + TERRAIN.margin) * 2) / TERRAIN.cell);
  const extent = (tiles * TERRAIN.cell) / 2;
  const heights = new Float32Array((tiles + 1) ** 2);
  for (let row = 0; row <= tiles; row++) {
    for (let col = 0; col <= tiles; col++) {
      const p = { x: col * TERRAIN.cell - extent, z: row * TERRAIN.cell - extent };
      let y = raw(p.x, p.z);
      if (road) {
        const { point, distance } = nearestOnRoad(road, p);
        const t = clamp01((distance - road.halfWidth - TERRAIN.cell) / ROAD.blend);
        if (t < 1) y = lerp(raw(point.x, point.z), y, smooth(t));
      }
      for (const f of levels) {
        // A tile of extra radius makes sure whole tiles are level, not just their corners.
        const t = clamp01((dist2d(p, f) - f.radius - TERRAIN.cell) / TERRAIN.flatBlend);
        y = lerp(f.y, y, smooth(t));
      }
      heights[row * (tiles + 1) + col] = y;
    }
  }
  return { tiles, extent, heights };
}

/** Radius of a mesa at a given height above sea level. */
export const mesaRadiusAt = (m: Mesa, y: number): number =>
  m.radius * lerp(1, MESA.taper, clamp01((y - m.base) / m.height));

/** Whether a straight line passes through a mesa. `pad` widens the rock a little. */
export function lineHitsMesa(m: Mesa, a: Vec3, b: Vec3, pad = 0): boolean {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const fx = a.x - m.x;
  const fz = a.z - m.z;
  const r = m.radius * ((1 + MESA.taper) / 2) + pad;
  const qa = dx * dx + dz * dz;
  const qc = fx * fx + fz * fz - r * r;
  let from = 0;
  let to = 1;
  if (qa < 1e-6) {
    if (qc > 0) return false;
  } else {
    const half = fx * dx + fz * dz;
    const disc = half * half - qa * qc;
    if (disc <= 0) return false;
    const root = Math.sqrt(disc);
    from = Math.max(0, (-half - root) / qa);
    to = Math.min(1, (-half + root) / qa);
    if (from >= to) return false;
  }
  // The line is straight, so it is lowest at one end of the stretch above the rock.
  return Math.min(lerp(a.y, b.y, from), lerp(a.y, b.y, to)) < m.top;
}

export class Terrain {
  readonly grid: HeightGrid;
  /** Rock formations inside the playable area. */
  readonly mesas: readonly Mesa[];
  /** Cliffs around the edge. */
  readonly rim: readonly Mesa[];

  constructor(
    halfSize: number,
    seed: number,
    flats: readonly (Vec2 & { radius: number })[],
    mesas: readonly MesaSpot[],
    rim: readonly MesaSpot[],
    road: Road | null = null,
  ) {
    this.grid = buildGrid(halfSize, seed, flats, road);
    const settle = (s: MesaSpot): Mesa => {
      const base = this.heightAt(s.x, s.z);
      return { ...s, base, top: base + s.height };
    };
    this.mesas = mesas.map(settle);
    this.rim = rim.map(settle);
  }

  /** Height of the ground, ignoring rock formations. */
  heightAt(x: number, z: number): number {
    const { tiles, extent, heights } = this.grid;
    const gx = clamp((x + extent) / TERRAIN.cell, 0, tiles - 1e-6);
    const gz = clamp((z + extent) / TERRAIN.cell, 0, tiles - 1e-6);
    const col = Math.floor(gx);
    const row = Math.floor(gz);
    const fx = gx - col;
    const fz = gz - row;
    const h = (r: number, c: number): number => heights[r * (tiles + 1) + c] ?? 0;
    const h00 = h(row, col);
    const h01 = h(row, col + 1);
    const h10 = h(row + 1, col);
    const h11 = h(row + 1, col + 1);
    // Each tile is two triangles, split from (row + 1, col) to (row, col + 1).
    return fx + fz <= 1
      ? h00 + (h01 - h00) * fx + (h10 - h00) * fz
      : h11 + (h10 - h11) * (1 - fx) + (h01 - h11) * (1 - fz);
  }

  /** Height of whatever is on top: the ground, or the top of a rock formation shorter than `maxRock`. */
  surfaceAt(x: number, z: number, maxRock = Infinity): number {
    let y = this.heightAt(x, z);
    for (const m of this.mesas) {
      if (m.height < maxRock && dist2d(m, { x, z }) < m.radius * MESA.taper) y = Math.max(y, m.top);
    }
    return y;
  }

  /** Whether something at `p` rests on top of a rock formation. */
  isOnMesa(p: Vec3): boolean {
    return this.mesas.some((m) => p.y > m.top - 0.5 && dist2d(m, p) < m.radius * MESA.taper + 1);
  }

  /** Whether rock hides two points from each other. */
  blocks(a: Vec3, b: Vec3): boolean {
    return this.mesas.some((m) => lineHitsMesa(m, a, b));
  }

  /** Whether a point is inside rock or underground. */
  isSolid(p: Vec3): boolean {
    if (p.y < this.heightAt(p.x, p.z)) return true;
    return this.mesas.some((m) => p.y < m.top && dist2d(m, p) < mesaRadiusAt(m, p.y));
  }

  /** Moves a ground position out of any rock it is in, leaving `margin` to spare. */
  pushOut(p: Vec2, margin: number): Vec2 {
    let { x, z } = p;
    for (const m of this.mesas) {
      const d = dist2d(m, { x, z });
      const keep = m.radius + margin;
      if (d >= keep) continue;
      const dir = d > 0.01 ? { x: (x - m.x) / d, z: (z - m.z) / d } : { x: 1, z: 0 };
      x = m.x + dir.x * keep;
      z = m.z + dir.z * keep;
    }
    return { x, z };
  }

  /** Where to head next to reach `goal` on the ground: the goal itself, or a point beside the rock in the way. */
  routeTo(from: Vec2, goal: Vec2, margin: number): Vec2 {
    const total = dist2d(from, goal);
    if (total < 0.01) return goal;
    const dir = { x: (goal.x - from.x) / total, z: (goal.z - from.z) / total };
    let nearest: Mesa | null = null;
    let nearestAlong = Infinity;
    for (const m of this.mesas) {
      const along = (m.x - from.x) * dir.x + (m.z - from.z) * dir.z;
      if (along <= 0 || along - m.radius > total || along >= nearestAlong) continue;
      const aside = Math.abs((m.x - from.x) * dir.z - (m.z - from.z) * dir.x);
      if (aside >= m.radius + margin * 0.6) continue;
      // The goal may be just in front of the rock.
      if (along > total && dist2d(m, goal) >= m.radius) continue;
      nearest = m;
      nearestAlong = along;
    }
    if (!nearest) return goal;
    const cross = (nearest.x - from.x) * dir.z - (nearest.z - from.z) * dir.x;
    const side = cross > 0 ? -1 : 1;
    const reach = nearest.radius + margin;
    return { x: nearest.x + dir.z * reach * side, z: nearest.z - dir.x * reach * side };
  }

  /**
   * Keeps a flying circle out of rock that reaches up to it. Returns the corrected
   * position and the direction it was pushed in, or null if nothing was touched.
   * Rock shorter than `flyOver` never blocks, even when approached from lower ground.
   */
  collideFlyer(p: Vec3, radius: number, flyOver: number): { x: number; z: number; normal: Vec2 } | null {
    let { x, z } = p;
    let normal: Vec2 | null = null;
    for (const list of [this.mesas, this.rim]) {
      for (const m of list) {
        if (m.height < flyOver || m.top < p.y) continue;
        const d = dist2d(m, { x, z });
        const keep = mesaRadiusAt(m, p.y) + radius;
        if (d >= keep) continue;
        normal = d > 0.01 ? { x: (x - m.x) / d, z: (z - m.z) / d } : { x: 1, z: 0 };
        x = m.x + normal.x * keep;
        z = m.z + normal.z * keep;
      }
    }
    return normal && { x, z, normal };
  }
}
