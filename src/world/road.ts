import { ROAD, type RoadConfig } from '../config/road';
import { clamp01, dist2d, type Vec2 } from '../core/math';
import type { Rng } from '../core/rng';

export interface Road {
  halfWidth: number;
  /** The middle of the road, from one end to the other. */
  points: Vec2[];
}

/** A gently winding road from one edge of the map to the other, on the far side from `avoid`. */
export function createRoad(config: RoadConfig, reach: number, avoid: Vec2, rng: Rng): Road {
  const alongX = rng.next() < 0.5;
  const side = (alongX ? avoid.z : avoid.x) > 0 ? -1 : 1;
  const offset = rng.range(...config.offset) * side;
  const swing = rng.range(...config.swing);
  const turn = (Math.PI * 2) / rng.range(...config.wavelength);
  const phase = rng.range(0, Math.PI * 2);
  const points: Vec2[] = [];
  const steps = Math.ceil((reach * 2) / ROAD.step);
  for (let i = 0; i <= steps; i++) {
    const along = -reach + (i / steps) * reach * 2;
    const across = offset + Math.sin(along * turn + phase) * swing;
    points.push(alongX ? { x: along, z: across } : { x: across, z: along });
  }
  return { halfWidth: config.halfWidth, points };
}

/** The closest point in the middle of the road, and how far away it is. */
export function nearestOnRoad(road: Road, p: Vec2): { point: Vec2; distance: number } {
  let point = p;
  let distance = Infinity;
  for (let i = 1; i < road.points.length; i++) {
    const a = road.points[i - 1]!;
    const b = road.points[i]!;
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const t = clamp01(((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz));
    const on = { x: a.x + dx * t, z: a.z + dz * t };
    const d = dist2d(on, p);
    if (d >= distance) continue;
    point = on;
    distance = d;
  }
  return { point, distance };
}

/** Distance from the edge of the asphalt. Negative on the road, endless if there is none. */
export const roadGap = (road: Road | null, p: Vec2): number =>
  road ? nearestOnRoad(road, p).distance - road.halfWidth : Infinity;
