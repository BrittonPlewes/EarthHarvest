import { CATCHES, OBSTACLE_KINDS, RACE, type Block, type CatchKind, type ObstacleKind } from '../config/race';
import { createRng, type Rng } from '../core/rng';

export interface RaceObstacle {
  id: number;
  kind: ObstacleKind;
  s: number;
  /** -1 mirrors it to the left side of the road. */
  side: 1 | -1;
}
export interface RaceCatch {
  id: number;
  kind: CatchKind;
  s: number;
  x: number;
}
export interface RaceRoad {
  obstacles: RaceObstacle[];
  catches: RaceCatch[];
  /** How far the middle of the road is to the right of where it started, and its height. */
  middle(s: number): number;
  height(s: number): number;
  /** How sharply it turns. Positive turns right. */
  bend(s: number): number;
}

/** The middle of the right lane. */
export const LANE = 2;

function pick<K extends string>(defs: Record<K, { weight: number }>, kinds: readonly K[], rng: Rng): K {
  let roll = rng.next() * kinds.reduce((sum, k) => sum + defs[k].weight, 0);
  return kinds.find((k) => (roll -= defs[k].weight) < 0) ?? kinds[0]!;
}

/** The solid parts of an obstacle, on the side where it stands. */
export function blocksOf({ kind, side }: RaceObstacle): Block[] {
  return OBSTACLE_KINDS[kind].blocks.map(({ x, y }) => ({ x: side === 1 ? x : [-x[1], -x[0]], y }));
}

/** Plans the road between two places: how it winds, what is in the way and what there is to snatch. */
export function planRace(seed: number): RaceRoad {
  const rng = createRng(seed ^ 0x5bd1e995);
  const waves = [[430, 34], [250, 13]].map(([length, size]) => ({ k: (Math.PI * 2) / (length! * rng.range(0.9, 1.15)), size: size! * rng.range(0.75, 1), phase: rng.range(0, 6.28) }));
  const hills = [[310, 4], [170, 1.6]].map(([length, size]) => ({ k: (Math.PI * 2) / (length! * rng.range(0.9, 1.15)), size: size!, phase: rng.range(0, 6.28) }));
  const sum = (list: typeof waves, s: number): number => list.reduce((v, w) => v + Math.sin(s * w.k + w.phase) * w.size, 0);

  const obstacles: RaceObstacle[] = [];
  const catches: RaceCatch[] = [];
  let id = 1;
  const { length, lead, runOut, slot } = RACE;
  const kinds = Object.keys(OBSTACLE_KINDS) as ObstacleKind[];
  const vehicles = (Object.keys(CATCHES) as CatchKind[]).filter((k) => CATCHES[k].speed > 0);
  const addCrate = (s: number): void => {
    const x = rng.next() < 0.6 ? rng.range(-6, -1.5) : rng.range(5, 6.5); // out of the way of the traffic
    catches.push({ id: id++, kind: 'crate', s, x });
  };
  // Something easy to start with.
  catches.push({ id: id++, kind: 'pickup', s: lead * 0.45, x: LANE });
  for (let s = lead; s <= length - runOut; s += slot) {
    // Never the same thing twice in a row.
    const last = obstacles.at(-1)?.kind;
    const fitting = kinds.filter((k) => k !== last && s / length >= OBSTACLE_KINDS[k].from);
    const kind = pick(OBSTACLE_KINDS, fitting, rng);
    obstacles.push({ id: id++, kind, s, side: 'sided' in OBSTACLE_KINDS[kind] && rng.next() < 0.5 ? -1 : 1 });
    // Traffic sets off right behind the obstacle and is met well before the next one.
    if (rng.next() < 0.8) catches.push({ id: id++, kind: pick(CATCHES, vehicles, rng), s: s + rng.range(8, 20), x: LANE });
    if (rng.next() < 0.6) addCrate(s + rng.range(40, 90));
  }
  return {
    obstacles,
    catches,
    middle: (s) => sum(waves, s) - sum(waves, 0),
    height: (s) => sum(hills, s) - sum(hills, 0),
    bend: (s) => waves.reduce((v, w) => v - Math.sin(s * w.k + w.phase) * w.size * w.k * w.k, 0),
  };
}
