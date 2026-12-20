import type { FindId } from './finds';
import { SHIP } from './ship';

/** Everything upgrades can change about the ship. */
export interface ShipStats {
  maxSpeed: number;
  capacityKg: number;
  hull: number;
  /** 1 = stock beam. Higher lifts faster. */
  beamStrength: number;
  /** 1 = stock beam. Higher lets the ship move more while lifting. */
  beamSteadiness: number;
  /** 1 = stock beam. Higher catches things further to the side. */
  beamWidth: number;
  /** How much light the ship reflects. Lower is harder to spot in the light. */
  shine: number;
  /** Phone calls take this many times as long. */
  callTime: number;
  /** Hull that grows back per second, away from home. */
  selfRepair: number;
  /** How many things the beam holds at once. */
  beamGrip: number;
}

export const BASE_STATS: Readonly<ShipStats> = {
  maxSpeed: SHIP.maxSpeed,
  capacityKg: SHIP.capacityKg,
  hull: SHIP.hull,
  beamStrength: 1,
  beamSteadiness: 1,
  beamWidth: 1,
  shine: 1,
  callTime: 1,
  selfRepair: 0,
  beamGrip: 1,
};

export interface UpgradeDef {
  name: string;
  blurb: string;
  stat: keyof ShipStats;
  /** Added to the stat for each level bought. */
  perLevel: number;
  /** Cost of each level, so its length is the highest level. */
  prices: readonly number[];
  /** How the shop shows the stat. */
  format: (value: number) => string;
}

const percent = (v: number): string => `${Math.round(v * 100)}%`;

/** A new upgrade is a new entry here. Ids are stored in saves, so never rename them. */
export const UPGRADES = {
  speed: {
    name: 'Engines',
    blurb: 'Fly faster',
    stat: 'maxSpeed',
    perLevel: 1.6,
    prices: [80, 140, 220, 320, 450],
    format: (v) => `${Math.round(v * 3.6)} km/h`,
  },
  capacity: {
    name: 'Hold',
    blurb: 'Carry more, and feel the weight less',
    stat: 'capacityKg',
    perLevel: 80,
    prices: [80, 140, 220, 320, 450],
    format: (v) => `${v} kg`,
  },
  beamStrength: {
    name: 'Beam power',
    blurb: 'Lift faster',
    stat: 'beamStrength',
    perLevel: 0.2,
    prices: [90, 160, 250, 360, 500],
    format: percent,
  },
  beamSteadiness: {
    name: 'Beam stability',
    blurb: 'Move more while lifting',
    stat: 'beamSteadiness',
    perLevel: 0.25,
    prices: [70, 120, 190, 280, 400],
    format: percent,
  },
  beamGrip: {
    name: 'Multi-beam',
    blurb: 'Lift more than one thing at a time',
    stat: 'beamGrip',
    perLevel: 1,
    prices: [180, 320, 500],
    format: (v) => `${v} at once`,
  },
  hull: {
    name: 'Hull plating',
    blurb: 'Take more hits',
    stat: 'hull',
    perLevel: 20,
    prices: [70, 120, 190, 280, 400],
    format: (v) => `${v}`,
  },
} as const satisfies Record<string, UpgradeDef>;

export type UpgradeId = keyof typeof UPGRADES;
export const UPGRADE_IDS = Object.keys(UPGRADES) as UpgradeId[];

interface ExtraDef {
  name: string;
  blurb: string;
  /** What has to be brought home first. */
  find: FindId;
  price: number;
  stat: keyof ShipStats;
  /** What the stat becomes. */
  value: number;
}
/** Things that can only be built from something special. Bought once. Ids are stored in saves, so never rename them. */
export const EXTRAS = {
  shadowPlating: { name: 'Shadow plating', blurb: 'Lamps, flashlights and daylight give you away less', find: 'meteorite', price: 200, stat: 'shine', value: 0.6 },
  wideBeam: { name: 'Wide beam', blurb: 'Catches things further to the side', find: 'cube', price: 180, stat: 'beamWidth', value: 1.4 },
  jammer: { name: 'Phone jammer', blurb: 'Calls to the police take twice as long', find: 'orb', price: 180, stat: 'callTime', value: 2 },
  livingHull: { name: 'Living hull', blurb: 'Slowly heals by itself, once nobody has hit you for a while', find: 'idol', price: 220, stat: 'selfRepair', value: 2 },
} as const satisfies Record<string, ExtraDef>;
export type ExtraId = keyof typeof EXTRAS;
export const EXTRA_IDS = Object.keys(EXTRAS) as ExtraId[];

export const CREDITS = {
  /** Credits per point delivered on a night that met its quota. */
  perPoint: 1,
  /** Extra credits for each point above the quota. */
  bonusPerPoint: 0.5,
  /** Share of the credits kept after a failed night, so nobody gets stuck. */
  failedShare: 0.25,
  /** For leaving by the road before dawn. */
  departure: 30,
} as const;

/** How each night gets harder than the last. */
export const NIGHTS = {
  quotaPerNight: 25,
  maxQuota: 350,
  /** Meteorites fall from this night on, until one was found. */
  meteorites: { fromNight: 3, chance: 0.5 },
  /** The mothership has one more special request from each of these nights on. */
  requests: [2, 5, 9],
  /** One more pair of UFO hunters is around from each of these nights on. */
  seekers: [4, 7, 10],
  /** Police heat thresholds are multiplied by this each night, down to a minimum. */
  heatFactor: 0.9,
  minHeatFactor: 0.5,
  /** The heat at which a land's `reinforcements` show up. */
  extraHeat: 0.9,
} as const;
