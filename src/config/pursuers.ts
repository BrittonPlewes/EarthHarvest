import type { Vec3 } from '../core/math';

export interface GunDef {
  range: number;
  everySec: number;
  damage: number;
  bulletSpeed: number;
  spread: number;
  /** How well they aim ahead of a moving ship: 0 = not at all, 1 = perfectly. */
  lead: number;
}

/**
 * Anyone who hunts the ship, described as data. Later tiers (militia, FBI...)
 * are new entries here, plus a line in a level's `response` list.
 */
export interface PursuerDef {
  name: string;
  /** Who they are, for messages. */
  force: 'police' | 'militia';
  massKg: number;
  half: { width: number; height: number; length: number };
  speed: number;
  searchSpeed: number;
  accel: number;
  /** Steering, in radians per second. */
  turnRate: number;
  /** How far it can see the ship in the dark and in full light. */
  sightDark: number;
  sightBright: number;
  /** Seconds of seeing the ship before it reacts, and of not seeing it before it loses track. */
  spotSec: number;
  loseSec: number;
  /** Parks about this far from the spot below the ship. */
  standOff: number;
  searchRadius: number;
  /** Who rides along, as an NPC archetype. Those inside can't shoot; only gunners in an open bed can. */
  crew: { archetype: string; count: number };
  /**
   * Everyone but the driver stands in the back, at these spots, and shoots from there. As long as
   * somebody does, the vehicle keeps circling the ship instead of stopping to let the crew out.
   */
  bed?: {
    spots: readonly Vec3[];
    /** Distance it keeps while circling. It slows down to `searchSpeed` once it is there. */
    circle: number;
    /** Aiming from a moving truck is hard: their shots spread this many times as wide. */
    shake: number;
  };
  /** The car stops and lets the crew out once the ship is this close, and calls them back beyond `recallRange`. */
  deployRange: number;
  deploySec: number;
  recallRange: number;
  /** Used by the crew, on foot. */
  gun: GunDef;
}

export const PURSUERS: Readonly<Record<string, PursuerDef>> = {
  patrolCar: {
    name: 'Police car',
    force: 'police',
    massKg: 1200,
    half: { width: 1.05, height: 0.75, length: 2.2 },
    speed: 13,
    searchSpeed: 8,
    accel: 12,
    turnRate: 2.4,
    sightDark: 21,
    sightBright: 44,
    spotSec: 0.7,
    loseSec: 3,
    standOff: 9,
    searchRadius: 28,
    crew: { archetype: 'officer', count: 2 },
    deployRange: 15,
    deploySec: 0.9,
    recallRange: 26,
    gun: { range: 20, everySec: 2.2, damage: 5, bulletSpeed: 30, spread: 1.6, lead: 0.5 },
  },
  // Faster than the police and shooting on the move, but with a shorter reach and a wilder aim.
  pickup: {
    name: 'Pickup truck',
    force: 'militia',
    massKg: 1500,
    half: { width: 1.05, height: 0.8, length: 2.6 },
    speed: 14.5,
    searchSpeed: 9,
    accel: 12,
    turnRate: 2.4,
    sightDark: 20,
    sightBright: 44,
    spotSec: 0.7,
    loseSec: 3,
    standOff: 7,
    searchRadius: 30,
    crew: { archetype: 'militia', count: 3 },
    bed: { spots: [{ x: -0.4, y: 0.95, z: -1.05 }, { x: 0.4, y: 0.95, z: -1.95 }], circle: 11, shake: 1.4 },
    deployRange: 13,
    deploySec: 0.6,
    recallRange: 24,
    gun: { range: 17, everySec: 2.8, damage: 6, bulletSpeed: 26, spread: 2.6, lead: 0.3 },
  },
};

export function getPursuer(id: string): PursuerDef {
  const d = PURSUERS[id];
  if (!d) throw new Error(`Unknown pursuer: ${id}`);
  return d;
}

/** Driving habits shared by all ground pursuers. */
export const DRIVING = {
  lookAhead: 9,
  whiskerAngle: 0.4,
  /** Room left when driving around rock formations. */
  mesaMargin: 5,
  /** Close enough to its chosen spot to stop. */
  parkDistance: 3,
  /** How far ahead a circling truck looks along its circle, in radians. */
  circleAhead: 0.9,
  /** The militia goes home after searching in vain for this long. */
  giveUpSec: 45,
  /** Barely moving for this long counts as stuck, so it backs up for a moment. */
  stuckSec: 0.6,
  reverseSec: 1,
  /** Stuck again within this time: it backs up further, up to this many times as far. */
  jamSec: 6,
  maxJams: 4,
  /** Stays this far outside the mothership's drop-off circle. */
  mothershipMargin: 14,
  /** How close officers must get to climb back in, and how long before they manage it regardless. */
  boardRadius: 3,
  boardTimeoutSec: 10,
  /** Climbing in takes at least this long after being called back. */
  boardSec: 1,
  /** An abandoned car is towed away after this long, once the ship is out of view. */
  towSec: 25,
  towDistance: 45,
  /** New arrivals appear at the map edge, at least this far from the ship. */
  spawnDistance: 65,
} as const;
