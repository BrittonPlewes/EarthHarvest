import type { SceneryKind } from './props';

/** Scenery that lights up its surroundings. A ship in the light is easier to spot. */
export interface LightDef {
  /** Nothing further away than this is lit. */
  reach: number;
  /** How much of the darkness it takes away right next to it, from 0 to 1. */
  exposes: number;
  /** For lamps that light up what is around them with a real light. */
  lamp?: {
    color: number;
    /** Where the light comes from, above the ground. */
    height: number;
    /** Brightness in the light's own units: what arrives gets weaker with the square of the distance. */
    power: number;
    /** Lamps on posts shine down in a visible cone. Fires and stages don't. */
    cone?: false;
  };
}

export const LIGHTS = {
  lampPost: { reach: 28, exposes: 0.6, lamp: { color: 0xffc46b, height: 8, power: 420 } },
  streetLamp: { reach: 22, exposes: 0.5, lamp: { color: 0xffc46b, height: 6, power: 240 } },
  // As wide as the glow on the ground.
  campfire: { reach: 8, exposes: 0.35 },
  // Aimed at the arena, but they light up the sky around them too.
  floodlight: { reach: 34, exposes: 0.6, lamp: { color: 0xfff2d6, height: 10.5, power: 700 } },
  stage: { reach: 24, exposes: 0.45, lamp: { color: 0xd27bff, height: 6, power: 300, cone: false } },
  effigy: { reach: 40, exposes: 0.55, lamp: { color: 0xff8a3c, height: 6, power: 900, cone: false } },
} as const satisfies Partial<Record<SceneryKind, LightDef>>;

/** A flashlight held on the ship takes away this much of the darkness, however many there are. */
export const FLASHLIGHT_EXPOSES = 0.3;

/** The same for the searchlight of a car whose crew knows how to use it. */
export const SPOTLIGHT_EXPOSES = 0.35;

/** Burning fuel lights up the land like a lamp does. */
export const FIRE_LAMP = { color: 0xff8a3c, height: 3.5, power: 520, reach: 34 } as const;

export const lightOf = (kind: SceneryKind): LightDef | undefined => (LIGHTS as Partial<Record<SceneryKind, LightDef>>)[kind];

/** Lamps look this much weaker in full daylight. */
export const LAMP_IN_DAYLIGHT = 0.3;

/** The ship counts as lit up, for the display, once lamps and fires add this much to the light of the sky. */
export const LIT_UP = 0.12;
