import type { CountrysideConfig } from './countryside';
import type { CityConfig } from './city';
import type { FestivalConfig } from './festival';
import type { RodeoConfig } from './rodeo';
import type { ContainmentConfig } from './containment';
import type { TributeConfig } from './tribute';
import type { ResponseTier } from './heat';
import type { JourneyConfig } from './journey';
import type { PropId, SceneryKind } from './props';
import type { RoadConfig } from './road';
import { CITY_LAND, DECK_LAND, DESERT_LAND, VALLEY_LAND, type LandForm, type MesaKind } from './terrain';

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

/** What the land looks like. */
export type Biome = 'desert' | 'rural' | 'urban' | 'orbit';

export interface LevelConfig {
  name: string;
  biome: Biome;
  land: LandForm;
  /** Set for nights that are part of a trip: in along the road, find the mothership, and out at the other end. */
  journey?: JourneyConfig;
  durationSec: number;
  quota: number;
  /** The ship can fly within ±halfSize on both axes. */
  halfSize: number;
  mothership: { x: number; z: number; dockRadius: number; secPerUnload: number };
  /** Placed in this order, so list the ones that matter most first. */
  camps: readonly CampKind[];
  road: RoadConfig | null;
  /** Farms and a town. Needs a road. */
  countryside?: CountrysideConfig;
  /** A grid of streets, which comes with its own road. */
  city?: CityConfig;
  /** A festival on a dry lakebed. */
  festival?: FestivalConfig;
  /** A rodeo, with stands all round. */
  rodeo?: RodeoConfig;
  /** On board the mothership, with its cells giving way. Such a night has no road, quota, clock or police. */
  containment?: ContainmentConfig;
  /** On board as well, but this time the hive is after the ship. */
  tribute?: TributeConfig;
  strays: number;
  crates: { crate: number; cargoBox: number };
  specials: {
    /** Tanks full of something. Every piece of scenery of this kind may have one nearby. */
    tanks: readonly { prop: PropId; near: SceneryKind; within: number; chance: number }[];
    meteoriteChance: number;
    /** Those who stand around a meteorite. */
    onlookers: readonly string[];
    /** Chance that something is hidden in one of the barns. */
    artifactChance: number;
    /** Those who look for strange things, in groups of this many, and how many groups there are. */
    seekers: { archetype: string; together: number; groups: number };
  };
  /** Single things scattered over the map. Placed in this order. */
  scenery: Partial<Record<SceneryKind, number>>;
  mesas: readonly MesaKind[];
  /** Cliffs that mark the edge of the map, if it has any. */
  rim: { radius: [number, number]; height: [number, number] } | null;
  /** Nothing spawns closer than this to the mothership. */
  clearRadius: number;
  /** Who the strays are. */
  roster: Roster;
  /** Who shows up as community heat rises. */
  response: readonly ResponseTier[];
  /** One more of these joins the response on each of these nights. */
  reinforcements: { pursuer: string; nights: readonly number[] };
}

export const PROTOTYPE_LEVEL: LevelConfig = {
  name: 'Desert outskirts',
  biome: 'desert',
  land: DESERT_LAND,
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
  specials: {
    tanks: [
      { prop: 'fuelTank', near: 'fuelPump', within: 9, chance: 1 },
      { prop: 'septicTank', near: 'diner', within: 10, chance: 1 },
      { prop: 'septicTank', near: 'camperVan', within: 6, chance: 0.3 },
    ],
    meteoriteChance: 0,
    onlookers: ['hiker', 'hiker'],
    artifactChance: 0,
    seekers: { archetype: 'ufoHunter', together: 2, groups: 0 },
  },
  scenery: { rock: 70, cactus: 110 },
  mesas: [
    // Tall: fly around these, or through the arches, whose height follows from the ship's.
    // Much taller, and the camera wouldn't show their tops.
    { formation: 'arch', count: 3, radius: [15, 17.5], height: [20, 20], gap: 7 },
    { formation: 'mitten', count: 3, radius: [12, 16], height: [20, 25], gap: 8 },
    { formation: 'butte', count: 4, radius: [10, 17], height: [17.5, 24], gap: 8 },
    { formation: 'sisters', count: 2, radius: [10, 12.5], height: [22, 27], gap: 8 },
    { formation: 'spire', count: 3, radius: [4.2, 6], height: [18, 26], gap: 8 },
    // Low: fly over these.
    { formation: 'low', count: 12, radius: [5, 14], height: [3, 6.5], gap: 3 },
  ],
  rim: { radius: [12, 17], height: [18, 28] },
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
  reinforcements: { pursuer: 'patrolCar', nights: [2] },
};

/** Farms and fields around a small town. */
/** The last desert night: a festival out on a dry lakebed. Nearly everyone is too far gone to mind the ship. */
export const FESTIVAL_LEVEL: LevelConfig = {
  name: 'The festival on the playa',
  biome: 'desert',
  land: DESERT_LAND,
  durationSec: 180,
  quota: 100,
  halfSize: 130,
  mothership: { x: -25, z: -25, dockRadius: 7, secPerUnload: 0.3 },
  camps: [{ count: 2, people: [3, 4], radius: 10, van: 'flowerVan', tent: 'tepee', roster: [{ archetype: 'hippie', weight: 1 }] }],
  road: {
    halfWidth: 4,
    offset: [15, 60],
    swing: [5, 12],
    wavelength: [140, 220],
    roster: [{ archetype: 'hippie', weight: 1 }],
    truckStop: null,
    layBys: { count: 0, people: [0, 0] },
  },
  festival: {
    playa: 50,
    ring: 25,
    camps: 22,
    dwellings: [
      { kind: 'tent', weight: 4 },
      { kind: 'tepee', weight: 2 },
      { kind: 'trailer', weight: 2 },
      { kind: 'flowerVan', weight: 1 },
      { kind: 'camperVan', weight: 1 },
    ],
    gate: 0.9,
    fires: 5,
    dancers: [18, 22],
    danceFloor: 9,
    campers: [12, 15],
    roster: [
      { archetype: 'reveler', weight: 4 },
      { archetype: 'hippie', weight: 1 },
    ],
    effigy: 14,
  },
  strays: 6,
  crates: { crate: 14, cargoBox: 6 },
  specials: {
    // The festival brings its own: see `FESTIVAL.tanks`.
    tanks: [],
    meteoriteChance: 0,
    onlookers: ['reveler', 'reveler'],
    artifactChance: 0,
    seekers: { archetype: 'ufoHunter', together: 2, groups: 0 },
  },
  scenery: { rock: 45, cactus: 70 },
  mesas: [
    { formation: 'arch', count: 2, radius: [15, 17.5], height: [20, 20], gap: 7 },
    { formation: 'mitten', count: 2, radius: [12, 16], height: [20, 25], gap: 8 },
    { formation: 'butte', count: 3, radius: [10, 17], height: [17.5, 24], gap: 8 },
    { formation: 'spire', count: 3, radius: [4.2, 6], height: [18, 26], gap: 8 },
    { formation: 'low', count: 8, radius: [5, 14], height: [3, 6.5], gap: 3 },
  ],
  rim: { radius: [12, 17], height: [18, 28] },
  clearRadius: 22,
  roster: [
    { archetype: 'reveler', weight: 3 },
    { archetype: 'hippie', weight: 1 },
  ],
  // Someone has to sober up enough to make a call, and the nearest police are far away.
  response: [
    { heat: 0.25, pursuer: 'patrolCar', count: 1 },
    { heat: 0.6, pursuer: 'patrolCar', count: 1 },
    { heat: 0.85, pursuer: 'patrolCar', count: 1 },
  ],
  reinforcements: { pursuer: 'patrolCar', nights: [] },
};

export const COUNTRYSIDE_LEVEL: LevelConfig = {
  name: 'Harvest Valley',
  biome: 'rural',
  land: VALLEY_LAND,
  durationSec: 180,
  quota: 100,
  halfSize: 130,
  mothership: { x: -25, z: -25, dockRadius: 7, secPerUnload: 0.3 },
  camps: [
    {
      count: 2,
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
    offset: [12, 45],
    swing: [5, 10],
    wavelength: [170, 240],
    roster: [{ archetype: 'trucker', weight: 1 }],
    truckStop: null,
    layBys: { count: 1, people: [1, 2] },
  },
  countryside: {
    town: { people: [11, 13], roster: [{ archetype: 'townsperson', weight: 5 }, { archetype: 'farmer', weight: 1 }], cargoBoxes: 3 },
    farms: {
      count: 5,
      people: [2, 3],
      roster: [{ archetype: 'farmer', weight: 1 }],
      patrols: 2,
      guards: 1,
      livestock: [{ archetype: 'cow', weight: 2 }, { archetype: 'sheep', weight: 1 }, { archetype: 'pig', weight: 1 }],
      chickens: [2, 5],
      fields: 3,
      workerChance: 0.6,
      hayBales: 4,
      pickupChance: 0.8,
    },
    herds: { count: 3, size: [4, 5], radius: 8, roster: [{ archetype: 'cow', weight: 2 }, { archetype: 'sheep', weight: 2 }], watchChance: 0.5, watcher: 'farmer' },
    groves: { count: 16, trees: [4, 8], spread: 9, pineShare: 0.4 },
  },
  strays: 12,
  crates: { crate: 14, cargoBox: 6 },
  specials: {
    tanks: [
      { prop: 'fuelTank', near: 'silo', within: 9, chance: 0.9 },
      { prop: 'septicTank', near: 'farmhouse', within: 9, chance: 0.8 },
      { prop: 'septicTank', near: 'townhouse', within: 8, chance: 0.4 },
      { prop: 'fuelTank', near: 'fuelPump', within: 8, chance: 0.5 },
    ],
    meteoriteChance: 0,
    onlookers: ['armedFarmer', 'farmer'],
    artifactChance: 0.65,
    seekers: { archetype: 'ufoHunter', together: 2, groups: 0 },
  },
  scenery: { oak: 26, pine: 12 },
  mesas: [],
  rim: null,
  clearRadius: 22,
  roster: [
    { archetype: 'townsperson', weight: 2 },
    { archetype: 'hiker', weight: 2 },
    { archetype: 'farmer', weight: 1 },
  ],
  // There is one sheriff's car. After that the farmers take over, and then it goes all the way up.
  response: [
    { heat: 0.15, pursuer: 'patrolCar', count: 1 },
    { heat: 0.4, pursuer: 'farmTruck', count: 1 },
    { heat: 0.6, pursuer: 'farmTruck', count: 1 },
    { heat: 0.95, pursuer: 'fbiCar', count: 2 },
  ],
  reinforcements: { pursuer: 'fbiCar', nights: [5] },
};

/** The last valley night: the county rodeo, with everyone in the stands and riders in the ring. */
export const RODEO_LEVEL: LevelConfig = {
  name: 'The county rodeo',
  biome: 'rural',
  land: VALLEY_LAND,
  durationSec: 180,
  quota: 100,
  halfSize: 130,
  mothership: { x: -25, z: -25, dockRadius: 7, secPerUnload: 0.3 },
  camps: [],
  road: {
    halfWidth: 4,
    offset: [12, 45],
    swing: [5, 10],
    wavelength: [170, 240],
    roster: [{ archetype: 'rodeoFan', weight: 1 }],
    truckStop: null,
    layBys: { count: 2, people: [1, 2] },
  },
  rodeo: {
    arena: 18,
    stands: { from: 3, depth: 7, height: 3.2, back: 5, gate: 0.75 },
    fans: [50, 58],
    roster: [{ archetype: 'rodeoFan', weight: 1 }],
    horses: [3, 4],
    bulls: [2, 3],
    hands: [2, 3],
    pens: { count: 2, size: [3, 4], radius: 6, roster: [{ archetype: 'cow', weight: 2 }, { archetype: 'horse', weight: 1 }] },
    trucks: 4,
    trailers: 3,
    floodlights: 4,
  },
  strays: 6,
  crates: { crate: 10, cargoBox: 4 },
  specials: {
    tanks: [{ prop: 'fuelTank', near: 'floodlight', within: 7, chance: 0.5 }],
    meteoriteChance: 0,
    onlookers: ['rodeoFan', 'rodeoFan'],
    artifactChance: 0,
    seekers: { archetype: 'ufoHunter', together: 2, groups: 0 },
  },
  scenery: { oak: 40, pine: 22 },
  mesas: [],
  rim: null,
  clearRadius: 22,
  roster: [
    { archetype: 'rodeoFan', weight: 2 },
    { archetype: 'hiker', weight: 1 },
  ],
  // The sheriff first. Then the ranchers fetch their guns from the trucks by the gate, and then the FBI comes.
  response: [
    { heat: 0.15, pursuer: 'patrolCar', count: 1 },
    { heat: 0.35, pursuer: 'farmTruck', count: 1 },
    { heat: 0.55, pursuer: 'farmTruck', count: 1 },
    { heat: 0.9, pursuer: 'fbiCar', count: 2 },
  ],
  reinforcements: { pursuer: 'fbiCar', nights: [] },
};

/** Streets full of people, with towers to hide behind. */
export const CITY_LEVEL: LevelConfig = {
  name: 'Downtown',
  biome: 'urban',
  land: CITY_LAND,
  durationSec: 180,
  quota: 100,
  halfSize: 130,
  mothership: { x: -25, z: -25, dockRadius: 7, secPerUnload: 0.3 },
  camps: [],
  road: null,
  city: {
    blocks: [{ use: 'shops', weight: 6 }, { use: 'mixed', weight: 10 }, { use: 'tower', weight: 4 }, { use: 'parking', weight: 2 }, { use: 'park', weight: 1 }],
    walkers: { count: [1, 3], roster: [{ archetype: 'commuter', weight: 4 }, { archetype: 'nightOwl', weight: 2 }, { archetype: 'nightWorker', weight: 1 }] },
    nightlife: { chance: 0.45, size: [2, 4], roster: [{ archetype: 'nightOwl', weight: 4 }, { archetype: 'commuter', weight: 1 }] },
    parkPeople: { count: [1, 2], roster: [{ archetype: 'nightOwl', weight: 1 }, { archetype: 'hippie', weight: 1 }, { archetype: 'commuter', weight: 1 }] },
    workers: { chance: 0.6, roster: [{ archetype: 'nightWorker', weight: 1 }] },
    guard: 'watchman',
    parked: { chance: 0.4, most: 20, roster: [{ def: 'sedan', weight: 3 }, { def: 'taxi', weight: 2 }] },
  },
  strays: 0,
  crates: { crate: 0, cargoBox: 0 },
  specials: {
    tanks: [{ prop: 'fuelTank', near: 'warehouse', within: 11, chance: 0.7 }],
    meteoriteChance: 0,
    onlookers: ['nightOwl', 'commuter'],
    artifactChance: 0.65,
    seekers: { archetype: 'blogger', together: 2, groups: 0 },
  },
  scenery: {},
  mesas: [],
  rim: null,
  clearRadius: 22,
  roster: [{ archetype: 'commuter', weight: 1 }],
  // Plenty of police, and the FBI has an office around the corner.
  response: [
    { heat: 0.2, pursuer: 'patrolCar', count: 1 },
    { heat: 0.45, pursuer: 'patrolCar', count: 1 },
    { heat: 0.7, pursuer: 'patrolCar', count: 1 },
    { heat: 0.95, pursuer: 'fbiCar', count: 1 },
  ],
  reinforcements: { pursuer: 'fbiCar', nights: [8, 10, 12] },
};

/** The last city night before the city goes on: a march against abductions, into a park where someone speaks from a stage. */
export const PROTEST_LEVEL: LevelConfig = {
  ...CITY_LEVEL,
  name: 'The protest',
  city: {
    ...CITY_LEVEL.city!,
    walkers: { ...CITY_LEVEL.city!.walkers, count: [0, 2] },
    protest: {
      marchers: [70, 80],
      crowd: [40, 50],
      roster: [
        { archetype: 'protester', weight: 8 },
        { archetype: 'hippie', weight: 1 },
        { archetype: 'nightOwl', weight: 1 },
      ],
      speaker: 'organizer',
      column: 30,
      floodlights: 4,
    },
  },
  specials: { ...CITY_LEVEL.specials, onlookers: ['protester', 'nightOwl'] },
  // With so many people about, someone calls sooner, and the police have officers nearby.
  response: [
    { heat: 0.15, pursuer: 'patrolCar', count: 1 },
    { heat: 0.35, pursuer: 'patrolCar', count: 1 },
    { heat: 0.6, pursuer: 'patrolCar', count: 1 },
    { heat: 0.9, pursuer: 'fbiCar', count: 1 },
  ],
  reinforcements: { pursuer: 'fbiCar', nights: [] },
};

/** Back on board: the cells give way one by one, and the earthlings run for the airlocks. */
export const CONTAINMENT_LEVEL: LevelConfig = {
  name: 'Containment leak',
  biome: 'orbit',
  land: DECK_LAND,
  // Only a safeguard: the night is over once every earthling is back in the core or adrift.
  durationSec: 300,
  quota: 0,
  halfSize: 80,
  mothership: { x: 0, z: 0, dockRadius: 8, secPerUnload: 0.22 },
  camps: [],
  road: null,
  // Everyone you may have met on the way here.
  containment: {
    cells: [
      { people: [7, 7], roster: [{ archetype: 'commuter', weight: 3 }, { archetype: 'nightOwl', weight: 2 }] },
      { people: [7, 7], roster: [{ archetype: 'reveler', weight: 3 }, { archetype: 'hippie', weight: 1 }] },
      { people: [6, 6], roster: [{ archetype: 'rodeoFan', weight: 1 }], one: 'bullRider', animals: { archetype: 'horse', count: 1 } },
      { people: [7, 7], roster: [{ archetype: 'protester', weight: 1 }], one: 'organizer' },
      { people: [7, 7], roster: [{ archetype: 'camper', weight: 3 }, { archetype: 'hiker', weight: 1 }, { archetype: 'trucker', weight: 1 }] },
      { people: [6, 6], roster: [{ archetype: 'townsperson', weight: 2 }, { archetype: 'nightWorker', weight: 1 }], animals: { archetype: 'cow', count: 2 } },
    ],
    firstSec: 3,
    everySec: 13,
    share: 0.5,
  },
  strays: 0,
  crates: { crate: 0, cargoBox: 0 },
  specials: { tanks: [], meteoriteChance: 0, onlookers: [], artifactChance: 0, seekers: { archetype: 'ufoHunter', together: 2, groups: 0 } },
  scenery: {},
  mesas: [],
  rim: null,
  clearRadius: 10,
  roster: [{ archetype: 'commuter', weight: 1 }],
  response: [],
  reinforcements: { pursuer: 'patrolCar', nights: [] },
};

/** The night after: the hive wants to honor its best pilot. It doesn't. */
export const TRIBUTE_LEVEL: LevelConfig = {
  ...CONTAINMENT_LEVEL,
  name: 'The tribute',
  containment: undefined,
  // Only a safeguard: it ends when the ship is out, or shot down.
  durationSec: 1800,
  tribute: { guards: [{ archetype: 'enforcer', count: 1 }, { archetype: 'drone', count: 4 }, { archetype: 'acolyte', count: 6 }], hits: 2 },
};

/** Nights on board the mothership, which aren't on any road. */
export const isAboard = (l: LevelConfig): boolean => l.containment !== undefined || l.tribute !== undefined;

/** Which land each night is played in. The last one goes on forever. */
export const LANDS: readonly {
  /** For `?land=`, when it isn't the biome. */
  id?: string;
  fromNight: number;
  level: LevelConfig;
  /** The stops along the road, one for each night. They start over if there are more nights. */
  places: readonly string[];
  /** Back to a land that was played before: not announced as new. */
  returns?: boolean;
}[] = [
  { fromNight: 1, level: PROTOTYPE_LEVEL, places: ['Dusty Flats', 'Cactus Junction', 'Coyote Gulch', 'Rattlesnake Bend', 'Last Chance Gas'] },
  { id: 'festival', fromNight: 3, level: FESTIVAL_LEVEL, places: ['The Playa'] },
  { fromNight: 4, level: COUNTRYSIDE_LEVEL, places: ['Harvest Valley', 'Butterchurn', 'Pickle Creek', 'Cornwallow', 'Upper Moo', 'Haystack Hollow', 'Lower Moo', 'Turnip Falls'] },
  { id: 'rodeo', fromNight: 6, level: RODEO_LEVEL, places: ['Bronco County Fairgrounds'] },
  { fromNight: 7, level: CITY_LEVEL, places: ['Neon Heights', 'Downtown Glimmer'] },
  { id: 'protest', fromNight: 9, level: PROTEST_LEVEL, places: ['Civic Center'] },
  { id: 'mothership', fromNight: 10, level: CONTAINMENT_LEVEL, places: ['The mothership'] },
  { id: 'tribute', fromNight: 11, level: TRIBUTE_LEVEL, places: ['The mothership'] },
  { fromNight: 12, level: CITY_LEVEL, returns: true, places: ['Midtown', 'Bright Harbor', 'Skyline City', 'Gridlock', 'Uptown', 'Old Harbor', 'Neon Heights', 'Downtown Glimmer'] },
];

/** Hours since midnight on the first day, so dawn is 5:30 AM the next morning. */
export const CLOCK = { sunsetHour: 19.5, dawnHour: 29.5 } as const;
