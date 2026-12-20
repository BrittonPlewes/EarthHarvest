import { OBSTACLES } from '../config/props';
import type { Vec2, Vec3 } from '../core/math';
import { clamp, dist2d } from '../core/math';
import type { SceneryItem } from './generateLevel';

/** A building that hides people, stops bullets and gets in the way of the ship. Always square to the streets. */
export interface Building extends Vec2 {
  item: SceneryItem;
  halfX: number;
  halfZ: number;
  base: number;
  height: number;
}

export function createBuilding(item: SceneryItem, base: number): Building {
  const shape = OBSTACLES[item.kind];
  const [w, l] = 'radius' in shape ? [shape.radius, shape.radius] : [shape.halfWidth, shape.halfLength];
  const turned = Math.abs(Math.sin(item.yaw)) > 0.5;
  return { item, x: item.x, z: item.z, halfX: turned ? l : w, halfZ: turned ? w : l, base, height: shape.halfHeight * 2 };
}

export const topOfBuilding = (b: Building): number => b.base + b.height;

/** How far a spot is outside the walls. Negative inside. */
export const gapTo = (b: Building, p: Vec2): number => {
  const [dx, dz] = [Math.abs(p.x - b.x) - b.halfX, Math.abs(p.z - b.z) - b.halfZ];
  return dx > 0 && dz > 0 ? Math.hypot(dx, dz) : Math.max(dx, dz);
};

/** The part of a line over the ground that is above a building, as shares of its length, or null. `pad` makes the building wider. */
function crossing(b: Building, from: Vec2, to: Vec2, pad: number): [number, number] | null {
  let enter = 0;
  let leave = 1;
  for (const [start, end, middle, half] of [[from.x, to.x, b.x, b.halfX + pad], [from.z, to.z, b.z, b.halfZ + pad]] as const) {
    const way = end - start;
    if (Math.abs(way) < 1e-9) {
      if (Math.abs(start - middle) >= half) return null;
      continue;
    }
    const [p, q] = [(middle - half - start) / way, (middle + half - start) / way];
    enter = Math.max(enter, Math.min(p, q));
    leave = Math.min(leave, Math.max(p, q));
    if (enter >= leave) return null;
  }
  return [enter, leave];
}

/** Whether a straight line passes through a building. */
export function lineHitsBuilding(b: Building, from: Vec3, to: Vec3): boolean {
  const part = crossing(b, from, to, 0);
  if (!part) return false;
  const height = (t: number): number => from.y + (to.y - from.y) * t;
  return Math.min(height(part[0]), height(part[1])) < topOfBuilding(b);
}

/** Moves a spot out of a building, to the closest side, leaving `margin` to spare. */
export function pushOutOf(b: Building, p: Vec2, margin: number): Vec2 {
  const [dx, dz] = [p.x - b.x, p.z - b.z];
  const [outX, outZ] = [b.halfX + margin - Math.abs(dx), b.halfZ + margin - Math.abs(dz)];
  if (outX <= 0 || outZ <= 0) return p;
  return outX < outZ ? { x: p.x + Math.sign(dx || 1) * outX, z: p.z } : { x: p.x, z: p.z + Math.sign(dz || 1) * outZ };
}

/** How near a building along the way is, or null if it isn't in the way. */
export function inTheWay(b: Building, from: Vec2, goal: Vec2, margin: number): number | null {
  // Both ends may be closer to the wall than that, such as at a door.
  const pad = Math.min(margin * 0.6, gapTo(b, from) * 0.95, gapTo(b, goal) * 0.95);
  if (pad <= 0) return null;
  return crossing(b, from, goal, pad)?.[0] ?? null;
}

/** The first corner on the shortest way around a building. */
export function aroundBuilding(b: Building, from: Vec2, goal: Vec2, margin: number): Vec2 {
  const [x, z] = [b.halfX + margin, b.halfZ + margin];
  const corners = [{ x: b.x - x, z: b.z - z }, { x: b.x + x, z: b.z - z }, { x: b.x + x, z: b.z + z }, { x: b.x - x, z: b.z + z }];
  const clear = (p: Vec2, q: Vec2): boolean => crossing(b, p, q, 0) === null;
  let best = goal;
  let shortest = Infinity;
  const consider = (way: readonly Vec2[]): void => {
    // A corner that was reached is behind us.
    const left = way.filter((c, i) => i > 0 || dist2d(c, from) > 0.8);
    let length = 0;
    let at = from;
    for (const c of [...left, goal]) {
      if (!clear(at, c)) return;
      length += dist2d(at, c);
      at = c;
    }
    if (length < shortest) [best, shortest] = [left[0] ?? goal, length];
  };
  corners.forEach((c, i) => {
    consider([c]);
    consider([c, corners[(i + 1) % 4]!]);
    consider([c, corners[(i + 3) % 4]!]);
  });
  return best;
}

/** Where a flying circle is pushed by a wall, or null if it doesn't touch it. */
export function bumpInto(b: Building, p: Vec2, radius: number): { x: number; z: number; normal: Vec2 } | null {
  const near = { x: clamp(p.x, b.x - b.halfX, b.x + b.halfX), z: clamp(p.z, b.z - b.halfZ, b.z + b.halfZ) };
  const d = dist2d(near, p);
  if (d >= radius) return null;
  if (d > 0.001) {
    const normal = { x: (p.x - near.x) / d, z: (p.z - near.z) / d };
    return { x: near.x + normal.x * radius, z: near.z + normal.z * radius, normal };
  }
  const out = pushOutOf(b, p, radius);
  return { ...out, normal: { x: Math.sign(out.x - p.x), z: Math.sign(out.z - p.z) } };
}
