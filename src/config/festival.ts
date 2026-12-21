import type { Roster } from './level';
import type { PropId, SceneryKind } from './props';

/** A festival out on a dry lakebed: a circle of camps around a dance stage, and a burning effigy behind it. */
export interface FestivalConfig {
  /** The flat, pale lakebed. Nothing grows or stands on it but the festival. */
  playa: number;
  /** How far the camps stand from the stage, all the way round. */
  ring: number;
  /** Places to sleep around the ring, and how often each kind turns up. */
  camps: number;
  dwellings: readonly { kind: SceneryKind; weight: number }[];
  /** The ring is left open this wide (radians) toward the road side, as a way in. */
  gate: number;
  /** Small fires just inside the ring. */
  fires: number;
  /** Dancers in front of the stage, and how far they stray from it. */
  dancers: [number, number];
  danceFloor: number;
  /** People hanging around the camps. */
  campers: [number, number];
  roster: Roster;
  /** How far behind the stage the effigy stands, inside the ring and away from the camera. */
  effigy: number;
}

export const FESTIVAL = {
  /** Room kept free around the stage and the effigy. */
  room: { stage: 6, effigy: 3.5, dwelling: 2.6, fire: 1 },
  /** The generator's fuel and the portable toilets beside the stage: meters to its right and in front of it. */
  tanks: [
    { prop: 'fuelTank', right: 6.8, forward: -2.2 },
    { prop: 'septicTank', right: -6.8, forward: -1.5 },
    { prop: 'septicTank', right: -7.2, forward: 0.6 },
  ] as readonly { prop: PropId; right: number; forward: number }[],
  /** Colored pools of light that sweep over the dance floor. */
  stageLights: { count: 4, radius: 5.5, sweep: 7, speed: 0.6, colors: [0xff4fd8, 0x4fd8ff, 0xb46bff, 0x6bff9b] },
  /** The effigy is drawn this much bigger than its model. */
  effigyScale: 1.25,
  /** Flames up the effigy, in the model's own meters: where, and size. */
  flames: [
    [0, 0.2, 0, 2.6],
    [1.2, 0.8, 0.9, 1.8],
    [-1.1, 1.2, -0.8, 1.7],
    [0.4, 2.6, 0.6, 1.5],
    [0, 4.4, 0.1, 1.3],
    [0, 6.4, 0.2, 1.2],
    [1.4, 8.5, 0, 0.9],
    [-1.4, 8.5, 0, 0.9],
  ] as readonly (readonly [number, number, number, number])[],
} as const;
