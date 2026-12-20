/** A highway across the map, with places to stop along it. */
export interface RoadConfig {
  halfWidth: number;
  /** How far it runs from the middle of the map, on the far side from the mothership. */
  offset: [number, number];
  /** How far it swings to either side, and the length of one full swing. */
  swing: [number, number];
  wavelength: [number, number];
  roster: readonly { archetype: string; weight: number }[];
  truckStop: { radius: number; people: [number, number]; indoors: [number, number]; pickupChance: number; cargoBoxes: number } | null;
  /** Single trucks parked beside the road. */
  layBys: { count: number; people: [number, number] };
}

export const ROAD = {
  /** Distance between the points that describe its curve. */
  step: 4,
  /** The ground is level from side to side, blending into the hills over this distance. */
  blend: 9,
} as const;
