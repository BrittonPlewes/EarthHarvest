import type { Roster } from '../config/level';
import type { Rng } from '../core/rng';

export function pickWeighted(rng: Rng, roster: Roster): string {
  let roll = rng.next() * roster.reduce((s, r) => s + r.weight, 0);
  for (const r of roster) {
    roll -= r.weight;
    if (roll < 0) return r.archetype;
  }
  throw new Error('Level roster is empty');
}
