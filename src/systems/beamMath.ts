import { BEAM } from '../config/beam';
import { clamp01 } from '../core/math';

/** Upward speed while lifting. Heavier is slower. */
export const liftSpeed = (massKg: number, strength = 1): number =>
  strength * Math.max(BEAM.minLiftSpeed, BEAM.liftSpeed / (1 + massKg / BEAM.liftHalfSpeedKg));

/** Stability falls while the ship moves too fast, and recovers while it is calm. A steadier beam forgives more. */
export function nextStability(
  stability: number,
  shipSpeed: number,
  dt: number,
  safeSpeed: number = BEAM.safeSpeed,
  steadiness = 1,
): number {
  const over = shipSpeed - safeSpeed * steadiness;
  return clamp01(stability + (over > 0 ? (-over * BEAM.stabilityDrain) / steadiness : BEAM.stabilityRecover) * dt);
}
