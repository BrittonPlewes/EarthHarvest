import type { Roster } from './level';

/** A rodeo: a ring of dirt with a fence, stands on banks all round it, floodlights, holding pens and a parking lot. */
export interface RodeoConfig {
  /** The dirt ring, inside the fence. */
  arena: number;
  /** The bank the stands are built on: where it starts and tops out, from the fence, how high it gets, and how wide the gate (radians, toward +z). */
  stands: { from: number; depth: number; height: number; back: number; gate: number };
  /** People in the stands, and who they are. */
  fans: [number, number];
  roster: Roster;
  /** Ridden horses and bulls in the arena, and people standing about in it. */
  horses: [number, number];
  bulls: [number, number];
  hands: [number, number];
  /** Pens of animals waiting their turn, behind the stands. */
  pens: { count: number; size: [number, number]; radius: number; roster: Roster };
  /** Parked trucks: the ranchers' trucks become the militia. */
  trucks: number;
  /** Horse trailers parked behind the trucks: where people run to hide, and call the sheriff from. */
  trailers: number;
  floodlights: number;
}

export const RODEO = {
  /** Fence panels are this long. */
  panel: 3,
  /** Distance between rows of seats in the stands. */
  row: 1,
  /** Each straight stretch of stands covers about this many meters along the front. */
  stretch: 9,
  /** Ring of floodlights, this far outside the back of the stands. */
  lightsOut: 3,
} as const;
