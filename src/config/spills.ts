import type { LightDef } from './lights';

/** What happens when something full of fuel or filth breaks. */
export const SPILLS = {
  /** Fuel: an explosion, and then a fire that eats away at buildings and lights up the ship above it. */
  fire: {
    /** Losing this much speed (m/s) in a landing breaks the tank. A short drop doesn't. */
    breakSpeed: 7,
    blast: { radius: 11, damage: 170 },
    puddle: { radius: 4.5, lifeSec: 14 },
    /** Damage to buildings that stand in it, once every `tickSec`. */
    burn: { damage: 12, tickSec: 1 },
    light: { reach: 24, exposes: 0.5 } satisfies LightDef,
  },
  /** Sewage: a stinking cloud in which nobody can see, shoot, call or run. */
  slime: {
    breakSpeed: 6,
    puddle: { radius: 6.5, lifeSec: 12 },
    /** How long people gag after a full hit, and after walking into it later. */
    sickSec: 6,
    whiffSec: 2,
    /** How long a windshield stays covered. */
    blindSec: 6,
    /** The mothership pays this share for somebody who is covered in it. */
    valueShare: 0.5,
  },
  /** An explosion nearby breaks tanks too, if at least this much of its force reaches them, after a moment. */
  chain: { power: 0.3, fuseSec: 0.25 },
} as const;

export type SpillKind = 'fire' | 'slime';
