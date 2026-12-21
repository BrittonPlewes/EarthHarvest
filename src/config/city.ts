import type { Roster } from './level';
import type { ProtestConfig } from './protest';
import type { SceneryKind } from './props';

/** What a block of the city is used for. */
export type BlockUse = 'shops' | 'mixed' | 'tower' | 'parking' | 'park';

/** A grid of streets with buildings in between. */
export interface CityConfig {
  /** How often each use comes up. */
  blocks: readonly { use: BlockUse; weight: number }[];
  /** Those who walk around a block on the sidewalk, and how many per block. */
  walkers: { count: [number, number]; roster: Roster };
  /** Groups who hang around in front of a place that is open, and how big they are. */
  nightlife: { chance: number; size: [number, number]; roster: Roster };
  /** In every park. */
  parkPeople: { count: [number, number]; roster: Roster };
  /** Those who work at night, in alleys and on parking lots, and those who guard them. */
  workers: { chance: number; roster: Roster };
  guard: string;
  /** Vehicles parked along the streets: the chance for each side of a block, and the most there can be. */
  parked: { chance: number; most: number; roster: readonly { def: string; weight: number }[] };
  /** A march into one of the parks, on the night of a protest. */
  protest?: ProtestConfig;
}

export const STREETS = {
  /** The avenue is the road that leads into the city and out again. */
  avenueHalfWidth: 7.5,
  halfWidth: 6,
  sidewalk: 3,
  /** From the middle of one street to the next, sideways and up the map. */
  pitchX: [51, 58],
  pitchZ: [48, 54],
  /** Half the size of the park that the mothership hides in, and how far its middle is behind the drop-off circle. */
  hideout: { halfX: 28, halfZ: 26, behind: 9 },
  /** How far parked vehicles are from the middle of the street, and how far from a corner. */
  parkedOut: 4.75,
  parkedFromCorner: 9,
} as const;

/** How wide, deep and tall the buildings are comes from `OBSTACLES`. Tall ones reach higher than the ship flies. */
export const LOW_RISE: readonly { kind: SceneryKind; weight: number }[] = [
  { kind: 'brownstone', weight: 4 },
  { kind: 'cornerShop', weight: 3 },
  { kind: 'warehouse', weight: 2 },
  { kind: 'cinema', weight: 1 },
];
export const HIGH_RISE: readonly { kind: SceneryKind; weight: number }[] = [
  { kind: 'apartments', weight: 3 },
  { kind: 'hotel', weight: 2 },
  { kind: 'officeTower', weight: 3 },
  { kind: 'glassTower', weight: 2 },
];
/** These have people in front of them until late. */
export const OPEN_LATE: readonly SceneryKind[] = ['cornerShop', 'cinema', 'hotel'];

export const CITY = {
  /** Space between buildings: an alley is always wide enough to walk through. */
  alley: 3.4,
  /** Distance between the stops of those who walk around a block, so that nobody gives up halfway. */
  stepLength: 9,
  /** Buildings with the middle this far outside the map still stand in the way of the ship. */
  solidMargin: 12,
  treesPerPark: 11,
  hydrantChance: 0.5,
  dumpsterChance: 0.55,
  foodCartChance: 0.5,
} as const;
