import type { SceneryKind } from './props';

/**
 * The dash along the road between two nights. Distances are along the road (`s`), sideways from its
 * middle (`x`, right is positive) and up from the asphalt (`y`).
 */
/** How far along the road the race music steps up: past halfway, and the final stretch. */
export const RACE_MUSIC = { building: 0.5, final: 0.8 } as const;

export const RACE = {
  length: 1620,
  /** Open road before the first obstacle and after the last one. */
  lead: 150,
  runOut: 90,
  /** One obstacle in every stretch of this length. */
  slot: 120,
  /** Speeds up along the way, and a little more on every later night. */
  speed: { start: 30, end: 46, perNight: 0.02, most: 1.25, accel: 13 },
  /** Where the ship can go. */
  bounds: { x: 8.5, low: 2.3, high: 11.5 },
  start: { x: 0, y: 5 },
  steer: { across: 17, climb: 12.5, accel: 70 },
  /** Bends push the ship to the outside: meters per second, for each unit of bend times speed squared. */
  drift: 0.3,
  /** Half its size, a bit smaller than it looks. */
  ship: { x: 2.2, y: 0.6, s: 1.8 },
  beam: {
    radius: 3.4,
    /** It reaches the road from this height or lower: everywhere but up where the ship clears the power lines with room to spare. */
    reach: 8,
    /** From the road into the hold. */
    liftSec: 0.45,
  },
  crash: { cost: 6, slowTo: 0.4, safeSec: 1.8 },
  /** For getting through without a scratch. */
  cleanBonus: 15,
  /** Traffic waits until the ship is this close, so it is met about where it was planned. */
  wake: 125,
} as const;

/** A solid part of an obstacle: how far it reaches sideways and upward. `x` is mirrored on request. */
export interface Block {
  x: readonly [number, number];
  y: readonly [number, number];
}
interface ObstacleDef {
  blocks: readonly Block[];
  /** Half of how deep it is, along the road. */
  depth: number;
  weight: number;
  /** Only from this share of the race on, so it starts easy. */
  from: number;
  /** May stand on either side of the road. */
  sided?: boolean;
}

const ALL_ACROSS = [-30, 30] as const;
/**
 * What is in the way. No single height is safe for all of them, so the player has to climb and dive.
 * The model of each is in `src/render/raceModels.ts`, and has to match.
 */
export const OBSTACLE_KINDS = {
  /** Wires: go under or over. */
  powerLine: { blocks: [{ x: ALL_ACROSS, y: [4.3, 6.3] }], depth: 0.4, weight: 3, from: 0 },
  /** A dug-up road behind a barrier: go over. */
  roadWorks: { blocks: [{ x: [-9.5, 9.5], y: [0, 3.2] }], depth: 1.8, weight: 2, from: 0 },
  /** Only the space below it, between its legs, is free. */
  bridge: { blocks: [{ x: ALL_ACROSS, y: [6.3, 15] }, { x: [-30, -7], y: [0, 6.3] }, { x: [7, 30], y: [0, 6.3] }], depth: 3.2, weight: 2, from: 0.15 },
  /** Blocks one side of the road, from the ground up. */
  roadSign: { blocks: [{ x: [0.6, 12], y: [0, 14] }], depth: 0.5, weight: 3, from: 0, sided: true },
} as const satisfies Record<string, ObstacleDef>;
export type ObstacleKind = keyof typeof OBSTACLE_KINDS;

interface CatchDef {
  name: string;
  credits: number;
  /** 0 stands still by the road. Everything else drives in the right lane. */
  speed: number;
  weight: number;
}
/** What can be snatched along the way. */
export const CATCHES = {
  crate: { name: 'Crate', credits: 3, speed: 0, weight: 4 },
  pickup: { name: 'Pickup', credits: 5, speed: 12, weight: 4 },
  camperVan: { name: 'Camper van', credits: 7, speed: 11, weight: 3 },
  truck: { name: 'Donut truck', credits: 12, speed: 10, weight: 1 },
} as const satisfies Record<string, CatchDef>;
export type CatchKind = keyof typeof CATCHES;

/** What the signs along the road say, besides the towns ahead. */
export const ROAD_SIGNS = {
  services: [
    ['Truck stop', 'Fuel · Donuts', '2 miles'],
    ['Rest area', 'Next exit'],
    ['Big Dipper Diner', 'Open all night', '5 miles'],
    ['Last fuel', 'for 40 miles'],
    ['Donuts', 'Fresh at 5 AM', 'Next exit'],
  ],
  /** The only one that hints at us. At most once per race, and not in every race. */
  notice: ['See something odd?', 'Report it!', "It's your civic duty."],
  noticeChance: 0.6,
} as const;

/** Things beside the road, only for looks. `gap` is the room along the road for each, `from` and `to` how far from its middle. */
export interface Roadside {
  kind: SceneryKind;
  gap: number;
  from: number;
  to: number;
  scale: readonly [number, number];
}
export const ROADSIDE: Record<'desert' | 'rural' | 'urban', readonly Roadside[]> = {
  desert: [
    { kind: 'cactus', gap: 9, from: 12, to: 60, scale: [0.8, 1.5] },
    { kind: 'rock', gap: 9, from: 11.5, to: 55, scale: [0.6, 1.9] },
    { kind: 'tent', gap: 260, from: 16, to: 24, scale: [1, 1] },
  ],
  rural: [
    { kind: 'oak', gap: 10, from: 15, to: 75, scale: [0.9, 1.4] },
    { kind: 'pine', gap: 9, from: 22, to: 80, scale: [0.9, 1.5] },
    { kind: 'fence', gap: 3.1, from: 10.8, to: 10.8, scale: [1, 1] },
    { kind: 'barn', gap: 230, from: 26, to: 36, scale: [1, 1] },
    { kind: 'silo', gap: 260, from: 24, to: 34, scale: [1, 1] },
    { kind: 'farmhouse', gap: 250, from: 22, to: 34, scale: [1, 1] },
  ],
  // Out of town, before the city begins.
  urban: [
    { kind: 'oak', gap: 12, from: 15, to: 75, scale: [0.9, 1.4] },
    { kind: 'pine', gap: 14, from: 22, to: 80, scale: [0.9, 1.5] },
    { kind: 'warehouse', gap: 170, from: 24, to: 34, scale: [1, 1] },
    { kind: 'brownstone', gap: 210, from: 20, to: 30, scale: [1, 1] },
    { kind: 'streetLamp', gap: 40, from: 7.5, to: 7.5, scale: [1, 1] },
  ],
};
/** On the way to a city, its towers stand on the horizon from the start, and grow as it comes closer. */
export const SKYLINE = {
  /** How far ahead of the ship it stands, at the start and at the finish. */
  ahead: [420, 320],
  /** Its size at the start, against the size at the finish. */
  grow: 0.6,
  scale: 2.4,
  /** Sunk, so that it rises from behind the hills. */
  sunk: 12,
  /** Share of the color of the haze in front of it. */
  haze: 0.5,
  towers: 22,
  width: 240,
  /** Further away it melts into the haze. */
  tint: 0x7a7690,
} as const;

/** Only for looks. */
export const RACE_VIEW = {
  /** The night is nearly over: the race ends at sunrise. Moments in `SKY_KEYS`. */
  sky: [0.74, 0.97],
  camera: { back: 19, up: 10, lookAhead: 34, lookUp: 1.4, fov: 52, portraitFov: 70, followX: 0.8, followY: 0.75 },
  /** An outline shows where the ship will pass the next obstacle. It fades in between these distances. */
  outline: { from: 90, clear: 60 },
  /** How much of the glow around the sun is left. Looking right at it, all of it would be blinding. */
  glow: 0.42,
  /** Nothing is drawn further ahead than this, where the haze has swallowed it. */
  ahead: 185,
  /** The furthest anything is drawn, the skyline of a city included. */
  far: 520,
  behind: 22,
  /** How long it flies on after the finish. */
  outroSec: 1.6,
} as const;
