import { HEAT, type ResponseTier } from '../config/heat';
import { clamp01 } from '../core/math';

export const heatAfterCall = (heat: number): number => clamp01(heat + HEAT.perCall);

/** Heat fades slowly, but not while the ship is in plain sight of its pursuers. */
export const nextHeat = (heat: number, seen: boolean, dt: number): number =>
  seen ? heat : Math.max(0, heat - HEAT.decay * dt);

/** How many pursuers a tier should have out. Those already out stay until heat drops well below the threshold. */
export function wantedCount(tier: ResponseTier, heat: number, active: number): number {
  if (heat >= tier.heat) return tier.count;
  return heat >= tier.heat - HEAT.standDownMargin ? Math.min(active, tier.count) : 0;
}
