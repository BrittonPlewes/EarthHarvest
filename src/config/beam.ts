export const BEAM = {
  radius: 3.2,
  liftSpeed: 6,
  /** Mass at which the lift speed is halved. */
  liftHalfSpeedKg: 100,
  /** Even a car comes up at least this fast. */
  minLiftSpeed: 1.8,
  /** Ship speed you can keep while lifting without losing stability (m/s). */
  safeSpeed: 4,
  /** The same, for a vehicle that hangs right below the ship. */
  haulSafeSpeed: 8,
  /** Stability lost per second, for each m/s over the safe speed. */
  stabilityDrain: 0.16,
  stabilityRecover: 0.6,
  /** How firmly a lifted target is pulled toward the middle of the beam. */
  centeringGain: 4,
  centeringMaxSpeed: 9,
  /** A target further than radius × this slips out of the beam. */
  slipRadiusFactor: 1.8,
  /** How far below the ship a target is when it goes aboard (or dangles, if the hold is full). */
  hatchDrop: 1.8,
  /** Vehicles hang lower, so they stay in view. */
  vehicleDrop: 3,
  /** Each extra thing in the beam slows every one of them by this share. */
  sharedSlowdown: 0.15,
  tumbleSpeed: 1.6,
  /** Vehicles stay level and turn slowly instead. */
  vehicleSpin: 0.5,
} as const;
