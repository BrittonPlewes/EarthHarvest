import type { ResponseTier } from './heat';
import type { SceneryKind } from './props';
import type { RoadConfig } from './road';
import type { MesaKind } from './terrain';

export type Roster = readonly { archetype: string; weight: number }[];

/** A group of people around a fire, with places to hide. */
export interface CampKind {
  count: number;
  people: [number, number];
  radius: number;
  van: SceneryKind;
  tent: SceneryKind;
  roster: Roster;
}

export interface LevelConfig {
  name: string;
  durationSec: number;
  quota: number;
  /** The ship can fly within ±halfSize on both axes. */
  halfSize: number;
  mothership: { x: number; z: number; dockRadius: number; secPerUnload: number };
  /** Placed in this order, so list the ones that matter most first. */
  camps: readonly CampKind[];
  road: RoadConfig | null;
  strays: number;
  crates: { crate: number; cargoBox: number };
  scenery: { cactus: number; rock: number };
  mesas: readonly MesaKind[];
  /** Cliffs that mark the edge of the map. */
  rim: { radius: [number, number]; height: [number, number] };
  /** Nothing spawns closer than this to the mothership. */
  clearRadius: number;
  /** Who the strays are. */
  roster: Roster;
  /** Who shows up as community heat rises. */
  response: readonly ResponseTier[];
}

export const PROTOTYPE_LEVEL: LevelConfig = {
  name: 'Desert outskirts',
  durationSec: 180,
  quota: 100,
  halfSize: 130,
  mothership: { x: -25, z: -25, dockRadius: 7, secPerUnload: 0.3 },
  camps: [
    { count: 3, people: [4, 6], radius: 10, van: 'flowerVan', tent: 'tepee', roster: [{ archetype: 'hippie', weight: 1 }] },
    {
      count: 6,
      people: [3, 4],
      radius: 9,
      van: 'camperVan',
      tent: 'tent',
      roster: [
        { archetype: 'camper', weight: 3 },
        { archetype: 'hiker', weight: 1 },
      ],
    },
  ],
  road: {
    halfWidth: 4,
    offset: [15, 60],
    swing: [5, 12],
    wavelength: [140, 220],
    roster: [{ archetype: 'trucker', weight: 1 }],
    truckStop: { radius: 17, people: [4, 5], indoors: [1, 3], pickupChance: 0.8, cargoBoxes: 2 },
    layBys: { count: 2, people: [1, 2] },
  },
  strays: 10,
  crates: { crate: 20, cargoBox: 10 },
  scenery: { cactus: 110, rock: 70 },
  mesas: [
    // Tall: fly around these.
    { count: 7, radius: [9, 16], height: [20, 32], gap: 8 },
    // Spires: tall and narrow.
    { count: 8, radius: [3.5, 5.5], height: [22, 36], gap: 8 },
    // Low: fly over these.
    { count: 12, radius: [5, 14], height: [3, 6.5], gap: 3 },
  ],
  rim: { radius: [12, 17], height: [18, 34] },
  clearRadius: 22,
  roster: [
    { archetype: 'camper', weight: 3 },
    { archetype: 'hiker', weight: 1 },
  ],
  response: [
    { heat: 0.15, pursuer: 'patrolCar', count: 1 },
    { heat: 0.55, pursuer: 'patrolCar', count: 1 },
    { heat: 0.8, pursuer: 'patrolCar', count: 1 },
  ],
};

/** Hours since midnight on the first day, so dawn is 5:30 AM the next morning. */
export const CLOCK = { sunsetHour: 19.5, dawnHour: 29.5 } as const;
