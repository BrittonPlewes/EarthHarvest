import type { SceneryKind } from './props';

/** Something anchored that can be wrecked by dropping things on it. */
export interface StructureDef {
  name: string;
  /** For scale: a crate from full height does about 40, a cargo box about 90, a police car over 500. */
  health: number;
  /** How much of its height still blocks the way once it is wrecked. */
  rubble: number;
  /** Blows up when wrecked, hurting everything around it. Damage fades to nothing at the radius. */
  blast?: { radius: number; damage: number };
}

export const STRUCTURES: Partial<Record<SceneryKind, StructureDef>> = {
  tent: { name: 'Tent', health: 25, rubble: 0 },
  tepee: { name: 'Tepee', health: 25, rubble: 0 },
  camperVan: { name: 'Camper van', health: 75, rubble: 0.5 },
  flowerVan: { name: 'Flower van', health: 75, rubble: 0.5 },
  trailer: { name: 'Trailer', health: 90, rubble: 0.5 },
  stage: { name: 'Stage', health: 260, rubble: 0.3 },
  effigy: { name: 'Effigy', health: 120, rubble: 0.15 },
  truck: { name: 'Truck', health: 200, rubble: 0.5 },
  diner: { name: 'Diner', health: 420, rubble: 0.2 },
  fuelPump: { name: 'Fuel pump', health: 28, rubble: 0, blast: { radius: 12, damage: 200 } },
  donutSign: { name: 'Donut sign', health: 30, rubble: 0 },
  // Nearly as tall as the ship flies, so things don't fall far before they hit it.
  lampPost: { name: 'Lamp', health: 10, rubble: 0 },
  streetLamp: { name: 'Lamp', health: 10, rubble: 0 },
  floodlight: { name: 'Floodlight', health: 14, rubble: 0 },
  fence: { name: 'Fence', health: 12, rubble: 0 },
  barn: { name: 'Barn', health: 380, rubble: 0.4 },
  silo: { name: 'Silo', health: 200, rubble: 0.5 },
  farmhouse: { name: 'Farmhouse', health: 340, rubble: 0.5 },
  townhouse: { name: 'House', health: 300, rubble: 0.5 },
  store: { name: 'Store', health: 340, rubble: 0.5 },
  church: { name: 'Church', health: 420, rubble: 0.5 },
  waterTower: { name: 'Water tower', health: 90, rubble: 0.3 },
  // Towers are too big to wreck.
  brownstone: { name: 'House', health: 520, rubble: 0.5 },
  cornerShop: { name: 'Shop', health: 400, rubble: 0.5 },
  warehouse: { name: 'Warehouse', health: 440, rubble: 0.45 },
  cinema: { name: 'Cinema', health: 560, rubble: 0.5 },
  trafficLight: { name: 'Traffic light', health: 12, rubble: 0 },
  hydrant: { name: 'Hydrant', health: 20, rubble: 0 },
  bench: { name: 'Bench', health: 15, rubble: 0 },
  foodCart: { name: 'Food cart', health: 30, rubble: 0 },
};

export const WRECKING = {
  /** Looks battered below this share of its health. */
  batteredShare: 0.6,
  /** Hits weaker than this go unnoticed. */
  minHit: 8,
  /** Time between a fuel pump breaking and blowing up, so one can set off the next. */
  fuseSec: 0.3,
  /** How fast people are thrown out of a wrecked hiding place, and by a blast right next to them. */
  thrown: { out: 3, up: 4 },
  blasted: { out: 9, up: 6 },
  /** Space between a wreck and the people thrown out of it. */
  clearance: 1.2,
  /** How long the dust of a crash is in the air, and how far each kind can be heard. */
  burstSec: 1.8,
  noise: { splat: 12, hit: 18, collapse: 26, explosion: 45 },
} as const;
