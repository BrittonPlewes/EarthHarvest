import type { SceneryKind } from './props';

/**
 * Scenery that lights up its surroundings. Only for looks so far. Once light matters for stealth,
 * the same numbers can decide how well the ship and people are lit.
 */
export interface LightDef {
  color: number;
  /** Where the light comes from, above the ground. */
  height: number;
  /** Nothing further away than this is lit. */
  reach: number;
  /** Brightness in the light's own units: what arrives gets weaker with the square of the distance. */
  power: number;
}

export const LIGHTS: Partial<Record<SceneryKind, LightDef>> = {
  lampPost: { color: 0xffc46b, height: 8, reach: 28, power: 420 },
};

/** Lamps look this much weaker in full daylight. */
export const LAMP_IN_DAYLIGHT = 0.3;
