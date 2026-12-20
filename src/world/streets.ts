import { STREETS } from '../config/city';
import { dist2d, type Vec2 } from '../core/math';
import type { Rng } from '../core/rng';

/** A straight street right across the map. `at` is where its middle is. */
export interface Street {
  at: number;
  halfWidth: number;
}
/** A grid. */
export interface Streets {
  /** Up and down the map: `at` is an x. The avenue is one of them. */
  along: Street[];
  /** From left to right: `at` is a z. */
  across: Street[];
  avenue: Street;
}
/** The land between four streets, sidewalks included. */
export interface Block {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}

/** Streets in both directions, as far as `reach`, around the block where the mothership hides. */
export function planStreets(mothership: Vec2, reach: number, rng: Rng): Streets {
  const { halfWidth, avenueHalfWidth, hideout } = STREETS;
  const lines = (from: number, to: number, pitch: readonly [number, number]): Street[] => {
    const at = [from, to];
    while (at[0]! > -reach) at.unshift(at[0]! - rng.range(...pitch));
    while (at.at(-1)! < reach) at.push(at.at(-1)! + rng.range(...pitch));
    return at.map((a) => ({ at: a, halfWidth }));
  };
  const middle = mothership.z - hideout.behind;
  const along = lines(mothership.x - hideout.halfX - halfWidth, mothership.x + hideout.halfX + halfWidth, STREETS.pitchX);
  const across = lines(middle - hideout.halfZ - halfWidth, middle + hideout.halfZ + halfWidth, STREETS.pitchZ);
  const avenue = along.reduce((a, b) => (Math.abs(b.at) < Math.abs(a.at) ? b : a));
  avenue.halfWidth = avenueHalfWidth;
  return { along, across, avenue };
}

export function blocksOf({ along, across }: Streets): Block[] {
  return along.slice(1).flatMap((right, i) =>
    across.slice(1).map((below, k) => {
      const [left, above] = [along[i]!, across[k]!];
      return { x0: left.at + left.halfWidth, x1: right.at - right.halfWidth, z0: above.at + above.halfWidth, z1: below.at - below.halfWidth };
    }),
  );
}

const nearest = (list: readonly Street[], v: number): Street => list.reduce((a, b) => (Math.abs(b.at - v) < Math.abs(a.at - v) ? b : a));

/** Distance from the edge of the closest street. Negative on the street. */
export function streetGap({ along, across }: Streets, p: Vec2): number {
  const gap = (list: readonly Street[], v: number): number => Math.min(...list.map((s) => Math.abs(s.at - v) - s.halfWidth));
  return Math.min(gap(along, p.x), gap(across, p.z));
}

/** The closest spot in the middle of a street. */
export function onStreet({ along, across }: Streets, p: Vec2): Vec2 {
  const [a, b] = [nearest(along, p.x), nearest(across, p.z)];
  return Math.abs(a.at - p.x) < Math.abs(b.at - p.z) ? { x: a.at, z: p.z } : { x: p.x, z: b.at };
}

/** Where the streets leave the map. */
export const streetEnds = ({ along, across }: Streets, edge: number): Vec2[] =>
  [-edge, edge].flatMap((end) => [
    ...along.filter((s) => Math.abs(s.at) < edge).map((s) => ({ x: s.at, z: end })),
    ...across.filter((s) => Math.abs(s.at) < edge).map((s) => ({ x: end, z: s.at })),
  ]);

/** This close to a corner, a car starts to turn. */
const TURN_AT = 6.5;
/** A little beside a street still counts as on it. */
const BESIDE = 2.5;
/** Turning around is worth a detour of this many meters. */
const U_TURN = 16;

/** Where to steer to next to get to `goal`, a spot in the middle of a street, without leaving the streets. */
export function routeAlongStreets({ along, across }: Streets, from: Vec2, yaw: number, goal: Vec2): Vec2 {
  type Way = { next: Vec2; cost: number };
  const ways: Way[] = [];
  const add = (corners: readonly Vec2[]): void => {
    // Corners that were already reached don't count any more.
    const left = [...corners, goal];
    let cost = 0;
    let at = from;
    for (const c of left) {
      cost += dist2d(at, c);
      at = c;
    }
    const first = left.findIndex((c, i) => i === left.length - 1 || dist2d(from, c) > TURN_AT);
    const next = left[first]!;
    const d = dist2d(from, next);
    const ahead = d < 1 ? 1 : ((next.x - from.x) * Math.sin(yaw) + (next.z - from.z) * Math.cos(yaw)) / d;
    if (ahead < -0.3) cost += U_TURN;
    ways.push({ next, cost });
  };
  const on = (list: readonly Street[], v: number, room: number): Street[] => list.filter((s) => Math.abs(s.at - v) <= s.halfWidth + room);
  const [fromAlong, fromAcross] = [on(along, from.x, BESIDE), on(across, from.z, BESIDE)];
  if (fromAlong.length + fromAcross.length === 0) return onStreet({ along, across, avenue: along[0]! }, from);
  const exact = (list: readonly Street[], v: number): Street[] => list.filter((s) => Math.abs(s.at - v) < 0.1);
  const [goalAlong, goalAcross] = [exact(along, goal.x), exact(across, goal.z)];
  for (const f of fromAlong) {
    for (const g of goalAlong) {
      if (g === f) add([]);
      else for (const h of across) add([{ x: f.at, z: h.at }, { x: g.at, z: h.at }]);
    }
    for (const g of goalAcross) add([{ x: f.at, z: g.at }]);
  }
  for (const f of fromAcross) {
    for (const g of goalAcross) {
      if (g === f) add([]);
      else for (const h of along) add([{ x: h.at, z: f.at }, { x: h.at, z: g.at }]);
    }
    for (const g of goalAlong) add([{ x: g.at, z: f.at }]);
  }
  return ways.length === 0 ? goal : ways.reduce((a, b) => (b.cost < a.cost ? b : a)).next;
}
