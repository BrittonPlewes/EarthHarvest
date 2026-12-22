/** The night the hive turns on the ship: a tribute in the middle of the mothership, which is a trap. */
export interface TributeConfig {
  /** How many of each kind of guard stand in each quarter of the deck. */
  guards: readonly { archetype: string; count: number }[];
  /** Explosions it takes to blow an airlock open. */
  hits: number;
}

/** The deck is the same as on the night before (`DECK`), but without cells, and with an airlock in each quarter. */
export const TRIBUTE = {
  airlocks: 4,
  /** The ship comes in this far from the middle, at the side of the camera. */
  startAt: 64,
  /** The tribute is paid here. */
  core: { radius: 7 },
  /** The guards stand in arcs around the middle. The first arc is filled first, then the next, and over again. */
  arcs: [16, 40, 30, 59],
  /** Power columns beside each airlock, this far to either side of it. They stop shots, too. */
  pylonAside: 0.42,
  /** A cage closes around the ship for this long, while everybody takes aim. */
  heldSec: 2.6,
  /** Where canisters come up through the floor, between the airlocks. */
  racks: { at: 27, stock: 2, everySec: 9, clear: 4, apart: 1.1 },
  /** An explosion within this distance of the middle of an airlock counts as a hit. */
  hitRadius: 7.5,
  /** Once an airlock is open, its quarter of the deck empties: the closest go first. */
  vent: {
    /** Whoever comes this close to an open airlock later on goes too. */
    reach: 17,
    /** Meters per second at which the pull spreads across the deck. */
    spread: 34,
    accel: 30,
    maxSpeed: 27,
    /** How high they are swept over the low wall. */
    hop: 3.4,
    spin: [2, 6],
  },
  /** The guards who are left shoot this much faster for each airlock that is open. */
  fury: 0.25,
  /** While one of them hangs in the beam, the others shoot at this share of their usual speed, afraid to hit the wrong one. */
  hostage: 0.25,
  /** Each of them in the hold slows the others down for good: 1 means one guard aboard halves how fast they shoot. */
  aboard: 0.35,
  /** When an airlock opens, this many more drop in from the ceiling around the middle, unless it was the last one. */
  reserves: { archetype: 'drone', count: 3, at: 11, height: 9 },
  /** With all of them open, the ship has this long to get out before it is swept out itself. */
  doomSec: 22,
  /** The gap in the hull, to either side of the middle of an airlock, in radians. */
  gap: 0.075,
  /** The ship steers itself toward the gap from this close to it. */
  guide: 0.3,
  /** Outside, the ship flies off by itself. The mothership goes up a moment later. */
  away: { speed: 21, accel: 16, climb: 1.5, blastAfterSec: 2.1, sec: 8.5 },
  /** Explosions all over the deck while it falls apart. */
  rumbleEvery: [0.25, 0.8],
  credits: 300,
} as const;
