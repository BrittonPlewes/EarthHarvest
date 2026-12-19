/** How much vehicles suffer from falls and from things dropped on them. */
export const DAMAGE = {
  vehicleHealth: 100,
  /** Falls slower than this (m/s) do no harm. Above it, damage grows with speed. */
  safeFallSpeed: 6,
  perFallSpeed: 10,
  /** Losing this much speed in one step counts as hitting something. */
  startSpeed: 1,
  /** Corners touch down one by one, so a landing lasts until it falls slower than this, or this many steps. */
  landedSpeed: 1.5,
  landingSteps: 15,
  /** Things falling slower than this don't hurt what they land on. */
  crushSpeed: 4,
  /** Damage per kg·m/s. A crate from full height does about 40, a cargo box wrecks a car. */
  perMomentum: 0.039,
  /** A fall onto a mesa strands a car instead of wrecking it, so it always keeps this much health. */
  strandedHealth: 10,
  /** A hit at least this bad throws everyone out of the back of a truck. */
  throwDamage: 8,
  /** How long a crew needs to recover from a hit or a landing. */
  stunSec: 1.5,
  /** Counts as landed after being this slow for this long, or after `maxFallSec` whatever happens. */
  restSpeed: 0.7,
  restSec: 0.25,
  maxFallSec: 6,
} as const;
