import type { FindId } from './finds';
import type { SpillKind } from './spills';

/** Loose objects the beam can pick up. `value` counts toward the quota. */
export interface PropDef {
  name: string;
  massKg: number;
  value: number;
  /** Half the width, height and depth of the box. */
  half: number;
  /** What comes out when it is dropped from high enough. */
  spills?: SpillKind;
  /** Set for one-of-a-kind things. They stay in the hold until they are home. */
  find?: FindId;
}

export const PROPS = {
  crate: { name: 'Crate', massKg: 60, value: 4, half: 0.65 },
  cargoBox: { name: 'Cargo box', massKg: 160, value: 12, half: 1.05 },
  hayBale: { name: 'Hay bale', massKg: 120, value: 6, half: 0.8 },
  dumpster: { name: 'Dumpster', massKg: 220, value: 5, half: 0.95 },
  fuelTank: { name: 'Fuel tank', massKg: 140, value: 6, half: 0.8, spills: 'fire' },
  septicTank: { name: 'Septic tank', massKg: 180, value: 2, half: 0.85, spills: 'slime' },
  /** On board the mothership: whatever its engines run on. */
  canister: { name: 'Canister', massKg: 110, value: 0, half: 0.85, spills: 'fire' },
  meteorite: { name: 'Meteorite', massKg: 260, value: 40, half: 1.15, find: 'meteorite' },
  cube: { name: 'Humming cube', massKg: 90, value: 25, half: 0.8, find: 'cube' },
  orb: { name: 'Whispering orb', massKg: 70, value: 25, half: 0.8, find: 'orb' },
  idol: { name: 'Little green idol', massKg: 110, value: 25, half: 0.9, find: 'idol' },
} as const satisfies Record<string, PropDef>;

export type PropId = keyof typeof PROPS;
export const propDef = (id: PropId): PropDef => PROPS[id];

export type ObstacleShape =
  | { radius: number; halfHeight: number }
  | { halfWidth: number; halfHeight: number; halfLength: number };

/** Collision size of each piece of anchored scenery, at scale 1. */
export const OBSTACLES = {
  cactus: { radius: 0.45, halfHeight: 1.4 },
  rock: { radius: 0.95, halfHeight: 0.5 },
  tent: { radius: 1.8, halfHeight: 1 },
  campfire: { radius: 0.7, halfHeight: 0.2 },
  trailer: { halfWidth: 1.25, halfHeight: 1.4, halfLength: 3 },
  stage: { halfWidth: 4.6, halfHeight: 1.5, halfLength: 3.4 },
  effigy: { radius: 3, halfHeight: 6 },
  camperVan: { halfWidth: 1.15, halfHeight: 1.2, halfLength: 2.4 },
  flowerVan: { halfWidth: 1.15, halfHeight: 1.2, halfLength: 2.4 },
  tepee: { radius: 1.8, halfHeight: 1.9 },
  truck: { halfWidth: 1.3, halfHeight: 1.9, halfLength: 6.5 },
  diner: { halfWidth: 5, halfHeight: 1.8, halfLength: 2.8 },
  fuelPump: { halfWidth: 0.45, halfHeight: 0.9, halfLength: 0.35 },
  donutSign: { radius: 0.3, halfHeight: 3 },
  lampPost: { radius: 0.25, halfHeight: 4.2 },
  oak: { radius: 0.5, halfHeight: 3 },
  pine: { radius: 0.4, halfHeight: 3.4 },
  barn: { halfWidth: 4.6, halfHeight: 3.4, halfLength: 6 },
  silo: { radius: 1.9, halfHeight: 4.2 },
  farmhouse: { halfWidth: 4.2, halfHeight: 2.6, halfLength: 3.3 },
  fence: { halfWidth: 1.5, halfHeight: 0.55, halfLength: 0.1 },
  townhouse: { halfWidth: 3.6, halfHeight: 2.9, halfLength: 3.2 },
  store: { halfWidth: 4.8, halfHeight: 2.4, halfLength: 3.2 },
  church: { halfWidth: 3.1, halfHeight: 3, halfLength: 5.6 },
  waterTower: { radius: 2, halfHeight: 4.6 },
  streetLamp: { radius: 0.2, halfHeight: 3.1 },
  floodlight: { radius: 0.3, halfHeight: 5.4 },
  /** Only the wall at the back of a protest's stage stands in the way. Its platform is a `Plinth`. */
  rallyStage: { halfWidth: 5.8, halfHeight: 2.6, halfLength: 0.4 },
  // The city. Low buildings can be flown over, tall ones can't.
  brownstone: { halfWidth: 5, halfHeight: 4.2, halfLength: 5.5 },
  cornerShop: { halfWidth: 6, halfHeight: 2.8, halfLength: 5.5 },
  warehouse: { halfWidth: 7.5, halfHeight: 3.2, halfLength: 6 },
  cinema: { halfWidth: 7, halfHeight: 4, halfLength: 6 },
  apartments: { halfWidth: 7, halfHeight: 8.5, halfLength: 6 },
  hotel: { halfWidth: 7.5, halfHeight: 10, halfLength: 6 },
  officeTower: { halfWidth: 6.5, halfHeight: 12, halfLength: 6 },
  glassTower: { halfWidth: 6, halfHeight: 14, halfLength: 6 },
  trafficLight: { radius: 0.2, halfHeight: 2.6 },
  hydrant: { radius: 0.3, halfHeight: 0.45 },
  bench: { halfWidth: 1, halfHeight: 0.45, halfLength: 0.35 },
  foodCart: { halfWidth: 1.1, halfHeight: 1.1, halfLength: 0.7 },
  // On board the mothership. The ship flies over all but the pylons.
  bulkhead: { halfWidth: 3.6, halfHeight: 1.3, halfLength: 0.4 },
  hullPlate: { halfWidth: 5.1, halfHeight: 2.3, halfLength: 0.6 },
  airlock: { halfWidth: 4.8, halfHeight: 2.7, halfLength: 0.8 },
  pylon: { halfWidth: 1.9, halfHeight: 9, halfLength: 1.9 },
} as const satisfies Record<string, ObstacleShape>;

export type SceneryKind = keyof typeof OBSTACLES;

/** Buildings of a city, and the mothership's pylons: people can't look through them, and the ship can't fly through them. */
export const SOLID: readonly SceneryKind[] = ['brownstone', 'cornerShop', 'warehouse', 'cinema', 'apartments', 'hotel', 'officeTower', 'glassTower', 'pylon'];

export interface ShelterDef {
  name: string;
  capacity: number;
  /** How close to the door someone must get to slip inside. */
  enterRadius: number;
  /** How far the door is in front of the middle. */
  door?: number;
  /**
   * If someone runs in while at least `minimum` of these people are inside, they form a militia,
   * as long as a pickup is parked within `range`. They need `readySec` to get going.
   */
  rally?: { archetype: string; minimum: number; range: number; readySec: number };
}

/** Scenery people can hide in. */
export const SHELTERS: Partial<Record<SceneryKind, ShelterDef>> = {
  tent: { name: 'tent', capacity: 1, enterRadius: 2.7 },
  camperVan: { name: 'camper van', capacity: 3, enterRadius: 3.2 },
  flowerVan: { name: 'flower van', capacity: 4, enterRadius: 3.2 },
  tepee: { name: 'tepee', capacity: 2, enterRadius: 2.7 },
  trailer: { name: 'trailer', capacity: 3, enterRadius: 3.2 },
  truck: { name: 'truck', capacity: 2, enterRadius: 2.8, door: 5 },
  barn: { name: 'barn', capacity: 6, enterRadius: 2.4, door: 6 },
  farmhouse: { name: 'farmhouse', capacity: 4, enterRadius: 2.2, door: 3.3 },
  townhouse: { name: 'house', capacity: 3, enterRadius: 2.2, door: 3.2 },
  store: { name: 'store', capacity: 5, enterRadius: 2.2, door: 3.2 },
  church: { name: 'church', capacity: 8, enterRadius: 2.2, door: 5.6 },
  // Offices and warehouses are locked at night.
  brownstone: { name: 'house', capacity: 5, enterRadius: 2.2, door: 5.5 },
  cornerShop: { name: 'shop', capacity: 5, enterRadius: 2.2, door: 5.5 },
  cinema: { name: 'cinema', capacity: 12, enterRadius: 2.4, door: 6 },
  apartments: { name: 'apartment building', capacity: 10, enterRadius: 2.2, door: 6 },
  hotel: { name: 'hotel', capacity: 12, enterRadius: 2.4, door: 6 },
  diner: { name: 'diner', capacity: 6, enterRadius: 2.2, door: 2.8, rally: { archetype: 'trucker', minimum: 2, range: 18, readySec: 5 } },
};
