import { ROAD } from '../config/road';
import { DESERT_LAND, FORMATIONS, TERRAIN, type FormationId, type FormationPart, type LandForm, type RockFormId } from '../config/terrain';
import { clamp, clamp01, dist2d, lerp, type Vec2, type Vec3 } from '../core/math';
import { createRng } from '../core/rng';
import { aroundBuilding, bumpInto, createBuilding, gapTo, inTheWay, lineHitsBuilding, pushOutOf, topOfBuilding, type Building } from './buildings';
import type { SceneryItem } from './generateLevel';
import { createArch, isInArch, lineHitsArch, type Arch, type Bead } from './arch';
import { createMesaShape, mesaHeightAt, mesaRadiusAt, type MesaShape } from './mesaShape';
import { nearestOnRoad, type Road } from './road';

export interface MesaSpot extends Vec2 {
  radius: number;
  height: number;
  yaw: number;
}
/** Where a whole formation stands. It may be made of several mesas. */
export interface FormationSpot extends MesaSpot {
  formation: FormationId;
}
export interface Mesa extends MesaSpot {
  form: RockFormId;
  /** Ground height at its middle, and the height of its flat top. */
  base: number;
  top: number;
  shape: MesaShape;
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

/**
 * Ground that rises in a ring around a level place, like the bank under a rodeo's stands, and drops off behind.
 * Distances are from the middle of the place. It is left open over `gate` radians toward +z.
 */
export interface Bank {
  inner: number;
  top: number;
  outer: number;
  height: number;
  gate: number;
}

/** How high a bank raises the ground at `d` meters from its middle, in direction `angle` (0 = +z). */
export function bankHeight(bank: Bank, d: number, angle: number): number {
  const open = clamp01((Math.abs(Math.atan2(Math.sin(angle), Math.cos(angle))) - bank.gate / 2) / 0.12);
  if (open === 0 || d <= bank.inner || d >= bank.outer) return 0;
  const rise = d < bank.top ? (d - bank.inner) / (bank.top - bank.inner) : 1 - smooth((d - bank.top) / (bank.outer - bank.top));
  return bank.height * rise * open;
}

/** A raised box, like the platform of a stage, that people can stand on. Not part of the ground's shape. */
export interface Plinth {
  halfX: number;
  halfZ: number;
  height: number;
}

export type Flat = Vec2 & { radius: number; bank?: Bank; plinth?: Plinth };

function buildGrid(halfSize: number, seed: number, flats: readonly Flat[], road: Road | null, land: LandForm): HeightGrid {
  const hills = createNoise(seed, land.hills.spacing);
  const bumps = createNoise(seed ^ 0x5bd1e995, land.bumps.spacing);
  const raw = (x: number, z: number): number => hills(x, z) * land.hills.height + bumps(x, z) * land.bumps.height;
  /** The climb beyond the edge. */
  const climb = (p: Vec2): number => {
    if (!land.rise) return 0;
    const out = smooth(clamp01((Math.max(Math.abs(p.x), Math.abs(p.z)) - halfSize) / land.rise.over));
    if (out === 0 || !road) return out * land.rise.height;
    return out * land.rise.height * smooth(clamp01((nearestOnRoad(road, p).distance - road.halfWidth - TERRAIN.cell) / land.rise.roadGap));
  };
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
        if (f.bank) y += bankHeight(f.bank, dist2d(p, f), Math.atan2(p.x - f.x, p.z - f.z));
      }
      heights[row * (tiles + 1) + col] = y + climb(p);
    }
  }
  return { tiles, extent, heights };
}

/** How finely lines are checked against rock, in meters. */
const LINE_STEP = 1.2;
/** How far a flyer reaches above and below its middle. */
const FLYER_HALF_HEIGHT = 1;

/** Whether a straight line passes through a mesa. `pad` widens the rock a little. */
export function lineHitsMesa(m: Mesa, a: Vec3, b: Vec3, pad = 0): boolean {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const fx = a.x - m.x;
  const fz = a.z - m.z;
  const qa = dx * dx + dz * dz;
  const qc = fx * fx + fz * fz - (m.radius + pad) ** 2;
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
  // The line is straight, so it is lowest at one end of the stretch that could touch the rock.
  if (Math.min(lerp(a.y, b.y, from), lerp(a.y, b.y, to)) >= m.top) return false;
  const steps = Math.max(1, Math.ceil(((to - from) * Math.hypot(dx, dz, b.y - a.y)) / LINE_STEP));
  for (let i = 0; i <= steps; i++) {
    const t = lerp(from, to, i / steps);
    const y = lerp(a.y, b.y, t);
    if (y >= m.top) continue;
    const x = fx + dx * t;
    const z = fz + dz * t;
    if (Math.hypot(x, z) < mesaRadiusAt(m, Math.atan2(x, z), y) + pad) return true;
  }
  return false;
}

const directionFrom = (m: Vec2, p: Vec2): number => Math.atan2(p.x - m.x, p.z - m.z);

export class Terrain {
  readonly grid: HeightGrid;
  readonly land: LandForm;
  /** Rock formations inside the playable area. */
  readonly mesas: readonly Mesa[];
  /** Cliffs around the edge. */
  readonly rim: readonly Mesa[];
  readonly arches: readonly Arch[];
  /** Buildings in a city, which block the view and the way. */
  readonly buildings: readonly Building[];
  /** What to walk and drive around: whole formations, and the legs of arches. */
  private readonly obstacles: readonly (Vec2 & { radius: number })[];
  private readonly plinths: readonly (Vec2 & { plinth: Plinth })[];

  constructor(
    halfSize: number,
    seed: number,
    flats: readonly Flat[],
    formations: readonly FormationSpot[],
    rim: readonly MesaSpot[],
    road: Road | null = null,
    land: LandForm = DESERT_LAND,
    buildings: readonly SceneryItem[] = [],
  ) {
    this.land = land;
    this.grid = buildGrid(halfSize, seed, flats, road, land);
    this.plinths = flats.filter((f): f is Flat & { plinth: Plinth } => f.plinth !== undefined);
    const settle = ({ x, z, radius, height, yaw }: MesaSpot, form: RockFormId): Mesa => {
      const s = { x, z, radius, height, yaw };
      const base = this.heightAt(s.x, s.z);
      return { ...s, form, base, top: base + height, shape: createMesaShape(s, form, base, (px, pz) => this.heightAt(px, pz)) };
    };
    const rocks = formations.filter((f) => f.formation !== 'arch');
    this.mesas = rocks.flatMap((f) => {
      const parts: readonly FormationPart[] = f.formation === 'arch' ? [] : FORMATIONS[f.formation];
      return parts.map((part, i) => {
        const out = part.along * f.radius;
        return settle(
          {
            x: f.x + Math.sin(f.yaw) * out,
            z: f.z + Math.cos(f.yaw) * out,
            radius: f.radius * part.radius,
            height: f.height * part.height,
            yaw: f.yaw + i * 1.9,
          },
          part.form,
        );
      });
    });
    this.rim = rim.map((m) => settle(m, 'rim'));
    this.arches = formations.filter((f) => f.formation === 'arch').map((f) => createArch(f, this.heightAt(f.x, f.z)));
    this.obstacles = [...rocks, ...this.arches.flatMap((a) => a.feet)];
    this.buildings = buildings.map((s) => createBuilding(s, this.heightAt(s.x, s.z)));
  }

  /** Height of the ground, ignoring rock formations. */
  heightAt(x: number, z: number): number {
    return this.groundAt(x, z) + this.plinthAt(x, z);
  }

  private plinthAt(x: number, z: number): number {
    for (const p of this.plinths) if (Math.abs(x - p.x) <= p.plinth.halfX && Math.abs(z - p.z) <= p.plinth.halfZ) return p.plinth.height;
    return 0;
  }

  /** The height of the ground itself. */
  groundAt(x: number, z: number): number {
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

  /** Height of whatever can be stood on: the ground, or the flat top of a rock formation shorter than `maxRock`. */
  surfaceAt(x: number, z: number, maxRock = Infinity): number {
    let y = this.heightAt(x, z);
    for (const m of this.mesas) {
      if (m.height < maxRock && this.isOver(m, { x, z }, 0)) y = Math.max(y, m.top);
    }
    for (const b of this.buildings) if (b.height < maxRock && gapTo(b, { x, z }) < 0) y = Math.max(y, topOfBuilding(b));
    return y;
  }

  /** Height of whatever can be seen from above, slopes of rock included. */
  skinAt(x: number, z: number): number {
    let y = this.heightAt(x, z);
    for (const m of this.mesas) {
      const d = dist2d(m, { x, z });
      if (d < m.radius) y = Math.max(y, mesaHeightAt(m, directionFrom(m, { x, z }), d) ?? y);
    }
    for (const b of this.buildings) if (gapTo(b, { x, z }) < 0) y = Math.max(y, topOfBuilding(b));
    return y;
  }

  /** Whether `p` is above the flat top of a mesa, give or take `margin`. */
  private isOver(m: Mesa, p: Vec2, margin: number): boolean {
    const d = dist2d(m, p);
    return d < m.radius + margin && d < mesaRadiusAt(m, directionFrom(m, p), m.top) + margin;
  }

  /** Whether something at `p` rests on top of a rock formation, or on a roof. */
  isOnMesa(p: Vec3): boolean {
    return this.mesas.some((m) => p.y > m.top - 0.5 && this.isOver(m, p, 1)) || this.buildings.some((b) => b.height > 0 && p.y > topOfBuilding(b) - 0.5 && gapTo(b, p) < 1);
  }

  /** Call when a building has come down. `rubble` is the share of its height that is left. */
  collapse(item: SceneryItem, rubble: number): void {
    const b = this.buildings.find((o) => o.item === item);
    if (b) b.height *= rubble;
  }

  /** Whether rock or a building hides two points from each other. */
  blocks(a: Vec3, b: Vec3): boolean {
    return this.mesas.some((m) => lineHitsMesa(m, a, b)) || this.arches.some((arch) => lineHitsArch(arch, a, b)) || this.buildings.some((s) => lineHitsBuilding(s, a, b));
  }

  /** Whether a point is inside rock or a building, or underground. */
  isSolid(p: Vec3): boolean {
    if (p.y < this.heightAt(p.x, p.z) || this.arches.some((a) => isInArch(a, p)) || this.buildings.some((b) => p.y < topOfBuilding(b) && gapTo(b, p) < 0)) return true;
    return this.mesas.some((m) => {
      const d = dist2d(m, p);
      return p.y < m.top && d < m.radius && d < mesaRadiusAt(m, directionFrom(m, p), p.y);
    });
  }

  /** Moves a ground position out of any rock it is in, leaving `margin` to spare. */
  pushOut(p: Vec2, margin: number): Vec2 {
    let { x, z } = p;
    for (const m of this.obstacles) {
      const d = dist2d(m, { x, z });
      const keep = m.radius + margin;
      if (d >= keep) continue;
      const dir = d > 0.01 ? { x: (x - m.x) / d, z: (z - m.z) / d } : { x: 1, z: 0 };
      x = m.x + dir.x * keep;
      z = m.z + dir.z * keep;
    }
    for (const b of this.buildings) ({ x, z } = pushOutOf(b, { x, z }, margin));
    return { x, z };
  }

  /** Where to head next to reach `goal` on the ground: the goal itself, or a point beside the rock in the way. */
  routeTo(from: Vec2, goal: Vec2, margin: number): Vec2 {
    const total = dist2d(from, goal);
    if (total < 0.01) return goal;
    const dir = { x: (goal.x - from.x) / total, z: (goal.z - from.z) / total };
    let nearest: (Vec2 & { radius: number }) | null = null;
    let nearestAlong = Infinity;
    let building: Building | null = null;
    for (const b of this.buildings) {
      const along = (inTheWay(b, from, goal, margin) ?? Infinity) * total;
      if (along < nearestAlong) [building, nearestAlong] = [b, along];
    }
    for (const m of this.obstacles) {
      const along = (m.x - from.x) * dir.x + (m.z - from.z) * dir.z;
      if (along <= 0 || along - m.radius > total || along >= nearestAlong) continue;
      const aside = Math.abs((m.x - from.x) * dir.z - (m.z - from.z) * dir.x);
      if (aside >= m.radius + margin * 0.6) continue;
      // The goal may be just in front of the rock.
      if (along > total && dist2d(m, goal) >= m.radius) continue;
      nearest = m;
      nearestAlong = along;
    }
    if (!nearest) return building ? aroundBuilding(building, from, goal, margin) : goal;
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
        if (d >= m.radius + radius) continue;
        const a = directionFrom(m, { x, z });
        const r = mesaRadiusAt(m, a, p.y);
        // The wall isn't round, so it doesn't face straight away from the middle.
        const slant = (mesaRadiusAt(m, a + 0.1, p.y) - mesaRadiusAt(m, a - 0.1, p.y)) / 0.2 / r;
        const facing = 1 / Math.hypot(1, slant);
        const gap = (d - r) * facing;
        if (gap >= radius) continue;
        normal = {
          x: (Math.sin(a) - Math.cos(a) * slant) * facing,
          z: (Math.cos(a) + Math.sin(a) * slant) * facing,
        };
        x += normal.x * (radius - gap);
        z += normal.z * (radius - gap);
      }
    }
    for (const b of this.buildings) {
      if (b.height < flyOver || topOfBuilding(b) < p.y) continue;
      const hit = bumpInto(b, { x, z }, radius);
      if (hit) ({ x, z, normal } = hit);
    }
    for (const arch of this.arches) {
      if (dist2d(arch, { x, z }) > arch.radius + radius + 1) continue;
      // Only the ball it is deepest in: the next one would push it along the arch.
      let hit: { bead: Bead; keep: number; d: number } | null = null;
      for (const bead of arch.beads) {
        const dy = Math.max(0, Math.abs(p.y - bead.y) - FLYER_HALF_HEIGHT);
        if (dy >= bead.r) continue;
        const d = dist2d(bead, { x, z });
        const keep = Math.sqrt(bead.r ** 2 - dy ** 2) + radius;
        if (d < keep && (!hit || keep - d > hit.keep - hit.d)) hit = { bead, keep, d };
      }
      if (!hit) continue;
      const { bead, keep, d } = hit;
      normal = d > 0.01 ? { x: (x - bead.x) / d, z: (z - bead.z) / d } : { x: 1, z: 0 };
      x = bead.x + normal.x * keep;
      z = bead.z + normal.z * keep;
    }
    return normal && { x, z, normal };
  }
}
