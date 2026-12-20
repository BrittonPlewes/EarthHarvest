/**
 * Something ordinary the ship can look like for a while. Nobody reacts to it, until something breaks
 * the illusion: using the beam, moving too fast, or a skeptic who gets too close.
 */
export interface DisguiseDef {
  name: string;
  blurb: string;
  price: number;
  /** The fastest it can move and still look right (m/s). */
  maxSpeed: number;
  /** If true, the ship keeps to that speed by itself. Otherwise moving faster breaks the disguise. */
  drifts: boolean;
  /** Skeptics see through it within this distance, measured along the ground. */
  seeThrough: number;
  /** Those who look for strange things come closer to check it out from this far away. */
  notice: number;
}

/** Ids are stored in saves, so never rename them. */
export const DISGUISES = {
  cloud: {
    name: 'Cloud',
    blurb: 'Hold still, and people see a cloud. Moving or using the beam gives you away',
    price: 120,
    maxSpeed: 1.5,
    drifts: false,
    seeThrough: 9,
    notice: 30,
  },
  blimp: {
    name: 'Blimp',
    blurb: 'Drift along slowly without being noticed. Skeptics spot it from further away',
    price: 320,
    maxSpeed: 6,
    drifts: true,
    seeThrough: 12,
    notice: 42,
  },
} as const satisfies Record<string, DisguiseDef>;
export type DisguiseId = keyof typeof DISGUISES;
export const DISGUISE_IDS = Object.keys(DISGUISES) as DisguiseId[];

export const DISGUISE = {
  /** How long a full charge lasts, and how long it takes to get it back. */
  wearSec: 22,
  rechargeSec: 30,
  /** It can't be put on with less charge than this. */
  minCharge: 0.2,
  /** Once it was seen through or broken, it takes this long before it works again. */
  cooldownSec: 4,
  /** Moving this much too fast (m/s) goes unnoticed. */
  slack: 0.5,
} as const;
