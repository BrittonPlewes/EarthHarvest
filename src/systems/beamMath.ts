import { BEAM } from '../config/beam';
import { clamp01 } from '../core/math';

/** Upward speed while lifting. Heavier is slower. */
export const liftSpeed = (massKg: number): number =>
  BEAM.strength * Math.max(BEAM.minLiftSpeed, BEAM.liftSpeed / (1 + massKg / BEAM.liftHalfSpeedKg));

/** Stability falls while the ship moves too fast, and recovers while it is calm. */
export function nextStability(stability: number, shipSpeed: number, dt: number, safeSpeed: number = BEAM.safeSpeed): number {
  const over = shipSpeed - safeSpeed;
  return clamp01(stability + (over > 0 ? -over * BEAM.stabilityDrain : BEAM.stabilityRecover) * dt);
}
