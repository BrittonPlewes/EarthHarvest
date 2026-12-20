import { JOURNEY } from '../config/journey';
import type { LevelConfig } from '../config/level';
import { VIEW } from '../config/view';
import { dist2d, type Vec2 } from '../core/math';
import { createRng, type Rng } from '../core/rng';
import type { Road } from './road';

/** Where the ship comes in and goes out. Directions are of length 1, along the road. */
export interface Journey {
  start: Vec2 & { dir: Vec2 };
  exit: Vec2 & { dir: Vec2 };
  /** The road sign faces the camera. `points` is -1 if the way out is to its left on the screen, and 1 if it is to the right. */
  sign: Vec2 & { points: -1 | 1 };
}

/** Puts the mothership somewhere else on every map. It stays away from the middle, because the road needs room. */
export function hideMothership(level: LevelConfig, seed: number): LevelConfig {
  if (!level.journey) return level;
  const rng = createRng(seed ^ 0x5bd1e995); // separate stream from the layout
  const { near, far } = JOURNEY.mothership;
  const along = (): number => rng.range(near, far) * (rng.next() < 0.5 ? -1 : 1);
  return { ...level, mothership: { ...level.mothership, x: along(), z: along() } };
}

/** Plans the way along the road, from either end to the other. */
export function planJourney(road: Road, level: LevelConfig, rng: Rng): Journey {
  const within = (margin: number): Vec2[] => road.points.filter((p) => Math.max(Math.abs(p.x), Math.abs(p.z)) <= level.halfSize - margin);
  const forward = rng.next() < 0.5;
  const trip = (flip: boolean): { way: Vec2[]; out: Vec2[] } => {
    const [way, out] = [within(JOURNEY.startMargin), within(JOURNEY.exitMargin)];
    return flip ? { way: way.reverse(), out: out.reverse() } : { way, out };
  };
  let { way, out } = trip(forward);
  // Finding the mothership should take a little search.
  if (dist2d(way[0]!, level.mothership) < JOURNEY.mothership.fromStart) ({ way, out } = trip(!forward));
  const heading = (a: Vec2, b: Vec2): Vec2 => {
    const d = dist2d(a, b);
    return { x: (b.x - a.x) / d, z: (b.z - a.z) / d };
  };
  const end = out.at(-1)!;
  const dir = heading(out.at(-2)!, end);
  // The last spot on the road that is far enough from the exit.
  const beside = out.filter((p) => dist2d(p, end) >= JOURNEY.sign.before).at(-1)!;
  // On the far side of the road as seen by the camera, so it never hides the road.
  const { yaw } = VIEW.camera;
  const away = { x: -Math.sin(yaw), z: -Math.cos(yaw) };
  const side = -dir.z * away.x + dir.x * away.z > 0 ? 1 : -1;
  const back = (road.halfWidth + JOURNEY.sign.back) * side;
  return {
    start: { ...way[0]!, dir: heading(way[0]!, way[1]!) },
    exit: { ...end, dir },
    sign: { x: beside.x - dir.z * back, z: beside.z + dir.x * back, points: dir.x * Math.cos(yaw) - dir.z * Math.sin(yaw) > 0 ? 1 : -1 },
  };
}
