import type { Roster } from './level';
import type { SceneryKind } from './props';

export type { Roster };

export interface TownConfig {
  people: [number, number];
  roster: Roster;
  cargoBoxes: number;
}
export interface FarmConfig {
  count: number;
  /** In the yard. Others work in the fields. */
  people: [number, number];
  roster: Roster;
  /** How many of them walk a round through the yard, and how many stand guard with a gun. */
  patrols: number;
  guards: number;
  /** One kind of animal lives in the paddock. */
  livestock: Roster;
  chickens: [number, number];
  fields: number;
  /** Chance that someone is out in a field. */
  workerChance: number;
  hayBales: number;
  pickupChance: number;
}
/** Farmland: a small town along the road, and farms around it. */
export interface CountrysideConfig {
  town: TownConfig;
  farms: FarmConfig;
  /** Animals out in the meadows, some with a farmer who keeps watch. */
  herds: { count: number; size: [number, number]; radius: number; roster: Roster; watchChance: number; watcher: string };
  groves: { count: number; trees: [number, number]; spread: number; pineShare: number };
}

/** Distance from one row of crops to the next. Furrows in the ground match it. */
export const ROW_SPACING = 1.7;

export interface CropDef {
  name: string;
  /** Distance between plants along a row. */
  step: number;
}
export const CROPS = {
  corn: { name: 'Corn', step: 0.95 },
  wheat: { name: 'Wheat', step: 1.15 },
  cabbage: { name: 'Cabbage', step: 1.2 },
} as const satisfies Record<string, CropDef>;
export type CropId = keyof typeof CROPS;

export const FARM = {
  /** The level yard that holds the buildings. */
  radius: 19,
  fieldSize: [22, 34],
  fieldGap: 2,
  /** How far fields may be shifted along the yard, and how many places are tried. */
  fieldShift: 12,
  fieldTries: 60,
  /** How often to look for a spot with a free way to the road. */
  spotTries: 150,
  /** The dirt track to the road: how far it swings aside, and the room it needs. */
  laneBend: 9,
  laneStep: 3,
  laneRoom: 2.4,
  laneHalfWidth: 1.9,
} as const;

/** One building in a yard. Forward is toward the road. */
interface YardItem {
  kind: SceneryKind;
  right: number;
  forward: number;
  turn?: number;
}
export const FARMYARD: {
  items: readonly YardItem[];
  /** A square of fences, counted in pieces of fence. */
  paddock: { right: number; forward: number; across: number; down: number; segment: number };
  pickup: { right: number; forward: number };
  /** A round through the yard, past everything worth stealing. */
  round: readonly { right: number; forward: number }[];
  chickens: { right: number; forward: number; roam: number };
} = {
  items: [
    { kind: 'barn', right: -7.5, forward: -5.5 },
    { kind: 'silo', right: -14.4, forward: -7 },
    { kind: 'farmhouse', right: 10, forward: 6, turn: -0.25 },
    { kind: 'streetLamp', right: 3.2, forward: 1.5, turn: -1.2 },
    { kind: 'oak', right: 15.8, forward: -1 },
  ],
  paddock: { right: 8, forward: -10, across: 4, down: 3, segment: 3 },
  pickup: { right: -5, forward: 9 },
  round: [
    { right: 0, forward: 3 },
    { right: 0, forward: -9 },
    { right: 0, forward: -17 },
    { right: 9, forward: -17 },
    { right: 16.3, forward: -9 },
    { right: 9, forward: -3.4 },
    { right: 1, forward: 11 },
  ],
  chickens: { right: 0, forward: 4, roam: 6 },
};

interface TownItem {
  kind: SceneryKind;
  /** Position along the road, which side of it, and how far from its edge. */
  along: number;
  side: 1 | -1;
  back: number;
}
export const TOWN: { radius: number; overlap: number; buildings: readonly TownItem[] } = {
  /** Half the length of the town, all of it on level ground. */
  radius: 30,
  /** Its outer edge is mostly empty, so other things may reach this far into it. */
  overlap: 4,
  buildings: [
    { kind: 'church', along: -21, side: 1, back: 10.5 },
    { kind: 'townhouse', along: -7.5, side: 1, back: 8 },
    { kind: 'store', along: 5, side: 1, back: 8 },
    { kind: 'fuelPump', along: 13, side: 1, back: 4.5 },
    { kind: 'fuelPump', along: 16.5, side: 1, back: 4.5 },
    { kind: 'townhouse', along: 23, side: 1, back: 8.5 },
    { kind: 'townhouse', along: -20, side: -1, back: 8 },
    { kind: 'townhouse', along: -8, side: -1, back: 9 },
    { kind: 'waterTower', along: 1, side: -1, back: 17 },
    { kind: 'townhouse', along: 9, side: -1, back: 8 },
    { kind: 'townhouse', along: 21, side: -1, back: 8.5 },
    { kind: 'streetLamp', along: -14, side: 1, back: 1.6 },
    { kind: 'streetLamp', along: 0, side: -1, back: 1.6 },
    { kind: 'streetLamp', along: 10, side: 1, back: 1.6 },
    { kind: 'streetLamp', along: -27, side: -1, back: 1.6 },
    { kind: 'streetLamp', along: 27, side: -1, back: 1.6 },
  ],
};
