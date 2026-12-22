import type { Roster } from './level';

/** A cell full of earthlings on board the mothership, and who is in it. */
export interface CellConfig {
  roster: Roster;
  people: [number, number];
  /** Domesticated animals, which don't count as earthlings. */
  animals?: { archetype: string; count: number };
  /** Someone there is only one of. */
  one?: string;
}

/** A night on board, when the cells give way one after another. Replaces the quota, the clock and the police. */
export interface ContainmentConfig {
  /** Opened in a random order. There is room for six. */
  cells: readonly CellConfig[];
  /** The first cell fails after this long, and the others at this distance from each other. */
  firstSec: number;
  everySec: number;
  /** The share of all earthlings that has to be brought back. */
  share: number;
}

/** The round deck, in meters from its middle. Angles run from +z (toward the camera) to +x. */
export const DECK = {
  /** Where the hull stands, where the floor ends, and how far out the ship can fly. */
  hull: 77,
  floor: 80,
  shipReach: 71,
  /** The cells stand in a ring, at the same angles as the airlocks. */
  cells: { at: 32, radius: 8.5, roam: 6 },
  /** A low wall all round, with a doorway halfway between each two cells. */
  wall: { at: 50, doorway: 11 },
  /** People run along these circles: around the cells, and through the corridor beyond the wall. */
  inner: 45.5,
  aisle: 20,
  corridor: 62,
  airlock: { at: 70, radius: 4.6 },
} as const;
export const SECTORS = 6;

export const ESCAPE = {
  /** After their cell opens it takes them this long to notice. */
  noticeSec: [0.3, 5],
  /** An airlock opens this long after the first of them gets there. Until then they can still be picked up. */
  cycleSec: 6,
  /** The outer door stays open for this long. Anyone who comes in meanwhile starts a new cycle afterwards. */
  openSec: 1.6,
  /** Chance that somebody goes for the airlock beyond the nearest one. */
  wanderChance: 0.25,
  /** Those who don't run. They walk at this share of their running speed. */
  calm: { reveler: 0.55, hippie: 0.55, protester: 0.62, organizer: 0.6 } as Readonly<Record<string, number>>,
  /** The calmest of them stop for a dance: seconds between dances, and how long one lasts. */
  dancers: ['reveler', 'hippie'] as readonly string[],
  danceEvery: [5, 10],
  danceSec: [1.5, 3.5],
  /** Everyone else runs at this share of their usual speed: slippery floors, and nobody knows the way. */
  runShare: 0.9,
  /** Close enough to a spot on the way. */
  arrive: 1.6,
  /** Once it can't be won any more, or everyone is accounted for, the night goes on this long. */
  outroSec: 2.6,
  /** Credits for every earthling brought back beyond what the hive asked for. */
  extraCredits: 8,
} as const;

/** How they drift once they are outside. Speeds in m/s. */
export const DRIFT = {
  /** Blown out at this speed, which dies down to a slow drift. */
  blast: 22,
  blastFade: 1.6,
  out: 1.3,
  /** They sink past the edge of the deck once they are clear of it... */
  sinkAfterSec: 1.4,
  sink: 1.5,
  /** ...and most of them turn and pass below the glass floor, about this deep. */
  underShare: 0.75,
  turnAfterSec: 4,
  turnSec: 6,
  under: 2.2,
  depth: [7, 15],
  spin: [0.25, 0.9],
  /** Out of sight for good. */
  goneAfterSec: 200,
} as const;
