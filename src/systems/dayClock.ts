import { CLOCK } from '../config/level';
import { BRIGHTNESS_KEYS } from '../config/awareness';
import { lerp } from '../core/math';

/** In-game time of day for level progress 0 (sunset) to 1 (dawn), such as "11:40 PM". */
export function clockLabel(progress: number): string {
  // Rounded down to 10 minutes, so the display doesn't flicker.
  const minutes = Math.floor((lerp(CLOCK.sunsetHour, CLOCK.dawnHour, progress) * 60) / 10 + 1e-6) * 10;
  const h24 = Math.floor(minutes / 60) % 24;
  const m = String(minutes % 60).padStart(2, '0');
  return `${h24 % 12 || 12}:${m} ${h24 < 12 ? 'AM' : 'PM'}`;
}

/** How light the sky is, 0..1. Brighter means people spot the ship sooner. */
export function brightness(progress: number): number {
  let from = BRIGHTNESS_KEYS[0]!;
  for (const to of BRIGHTNESS_KEYS) {
    if (progress <= to.t) return to.t === from.t ? to.value : lerp(from.value, to.value, (progress - from.t) / (to.t - from.t));
    from = to;
  }
  return from.value;
}
