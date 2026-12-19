import { dist2d, type Vec2 } from '../../core/math';
import type { Shelter } from './npcWorld';

/** The closest shelter within range that still has room. */
export function nearestShelter(
  from: Vec2,
  shelters: readonly Shelter[],
  range: number,
): { shelter: Shelter; distance: number } | null {
  let best: Shelter | null = null;
  let distance = range;
  for (const s of shelters) {
    const d = s.occupants < s.capacity ? dist2d(s, from) : Infinity;
    if (d >= distance) continue;
    best = s;
    distance = d;
  }
  return best && { shelter: best, distance };
}
