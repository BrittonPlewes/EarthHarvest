import { JOURNEY } from '../config/journey';
import type { LevelConfig } from '../config/level';
import { VIEW } from '../config/view';
import { clamp, dist2d, lerp, type Vec2 } from '../core/math';
import { createRng } from '../core/rng';
import type { Road } from './road';

/** Where the ship comes in and goes out. Directions are of length 1, along the road. */
export interface Journey {
  start: Vec2 & { dir: Vec2 };
  exit: Vec2 & { dir: Vec2 };
  /** The road sign faces the camera. */
  sign: Vec2;
}

/** Away from the camera, along the ground. */
const AWAY: Vec2 = { x: -Math.sin(VIEW.camera.yaw), z: -Math.cos(VIEW.camera.yaw) };

/** The mothership itself hangs behind its drop-off circle. */
export const hullSpot = (dock: Vec2): Vec2 => ({ x: dock.x + AWAY.x * JOURNEY.hull.behind, z: dock.z + AWAY.z * JOURNEY.hull.behind });

/** Puts the mothership somewhere else on every map. It stays away from the middle, because the road needs room. */
export function hideMothership(level: LevelConfig, seed: number): LevelConfig {
  if (!level.journey) return level;
  const rng = createRng(seed ^ 0x5bd1e995); // separate stream from the layout
  const { near, far, down } = JOURNEY.mothership;
  const along = (max: number): number => (rng.next() < 0.5 ? -rng.range(near, far) : rng.range(near, max));
  return { ...level, mothership: { ...level.mothership, x: along(far), z: along(down) } };
}

/** The way along the road up to where the ship comes in. Gives the spot that is `left` meters before it, or past it if negative. */
export function wayIn(road: Road, start: Vec2): (left: number) => Vec2 {
  const { points } = road;
  const along = [0];
  for (let i = 1; i < points.length; i++) along.push(along[i - 1]! + dist2d(points[i - 1]!, points[i]!));
  const goal = along[points.findIndex((p) => dist2d(p, start) < 0.01)] ?? 0;
  return (left) => {
    const s = clamp(goal - left, 0, along.at(-1)!);
    const i = Math.min(points.length - 1, Math.max(1, along.findIndex((d) => d >= s)));
    const [a, b] = [points[i - 1]!, points[i]!];
    const f = (s - along[i - 1]!) / (along[i]! - along[i - 1]!);
    return { x: lerp(a.x, b.x, f), z: lerp(a.z, b.z, f) };
  };
}

/** Plans the way along the road: in at the bottom of the map, and out at the top. */
export function planJourney(road: Road, level: LevelConfig): Journey {
  const within = (margin: number): Vec2[] => road.points.filter((p) => Math.max(Math.abs(p.x), Math.abs(p.z)) <= level.halfSize - margin);
  const [way, out] = [within(JOURNEY.startMargin), within(JOURNEY.exitMargin)];
  const heading = (a: Vec2, b: Vec2): Vec2 => {
    const d = dist2d(a, b);
    return { x: (b.x - a.x) / d, z: (b.z - a.z) / d };
  };
  const end = out.at(-1)!;
  const dir = heading(out.at(-2)!, end);
  // The last spot on the road that is far enough from the exit.
  const beside = out.filter((p) => dist2d(p, end) >= JOURNEY.sign.before).at(-1)!;
  // On the far side of the road as seen by the camera, so it never hides the road.
  const side = -dir.z * AWAY.x + dir.x * AWAY.z > 0 ? 1 : -1;
  const back = (road.halfWidth + JOURNEY.sign.back) * side;
  return {
    start: { ...way[0]!, dir: heading(way[0]!, way[1]!) },
    exit: { ...end, dir },
    sign: { x: beside.x - dir.z * back, z: beside.z + dir.x * back },
  };
}
