export const SHIP = {
  /** Height above the ground. The ship rises and sinks gently with the hills. */
  altitude: 13,
  /** Crates leave the hold this far below the ship's middle. */
  hatchDrop: 1.2,
  altitudeEase: 3.5,
  /** Ground around and ahead of the ship is averaged, so it glides over bumps. */
  groundSampleRadius: 6,
  groundLookAheadSec: 0.45,
  /** Least height above the top of a low mesa. */
  mesaClearance: 6,
  /** Size of the ship when it bumps into rock. */
  bumpRadius: 2.4,
  maxSpeed: 20,
  /** Top speed with a vehicle in the beam. */
  haulSpeed: 7,
  /** Speeding up or slowing down along the direction of travel (m/s²). */
  accel: 26,
  /** Changing direction (m/s²). */
  turnAccel: 34,
  /** Slowing down with no input (m/s²). */
  brake: 18,
  capacityKg: 400,
  hull: 100,
  /** Hull restored per second while docked at the mothership, which also shields the ship. */
  repairPerSec: 18,
  /** A hull that heals by itself starts this long after the last hit. */
  selfRepairDelaySec: 5,
  /** Bullets passing this close to the middle of the ship hit it. */
  hitRadius: 2.6,
  /** How long a crash takes, from the last hit to the result screen. */
  crashSec: 2.4,
  crashGravity: 14,
  /** Share of each stat lost when the hold is completely full. */
  fullLoadPenalty: { speed: 0.45, accel: 0.6, turn: 0.6 },
} as const;
