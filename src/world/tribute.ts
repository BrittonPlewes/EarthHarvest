import { DECK } from '../config/containment';
import { TRIBUTE, type TributeConfig } from '../config/tribute';
import type { Vec2 } from '../core/math';
import type { Rng } from '../core/rng';
import { onCircle, placeHull, type AirlockSpot } from './containment';
import type { LevelLayout } from './generateLevel';

export interface TributeLayout {
  airlocks: AirlockSpot[];
  /** Where canisters come up through the floor. */
  racks: (Vec2 & { angle: number })[];
  start: Vec2;
}

const QUARTER = (Math.PI * 2) / TRIBUTE.airlocks;

/** Lines everybody up around the middle, facing it. */
export function placeTribute({ layout, rng }: { layout: LevelLayout; rng: Rng }, config: TributeConfig): TributeLayout {
  placeHull(layout, TRIBUTE.airlocks, [-TRIBUTE.pylonAside, TRIBUTE.pylonAside]);
  const crowd = config.guards.flatMap(({ archetype, count }) => Array.from({ length: count }, () => archetype));
  for (let q = 0; q < TRIBUTE.airlocks; q++) {
    TRIBUTE.arcs.forEach((r, arc) => {
      const here = crowd.filter((_, i) => i % TRIBUTE.arcs.length === arc);
      here.forEach((archetype, i) => {
        // Evenly over the quarter, but not in front of the airlock, where the ship comes in.
        const share = (i + 0.5) / here.length;
        const a = q * QUARTER + (share + 0.06 * (rng.next() - 0.5)) * QUARTER;
        layout.people.push({ ...onCircle(a, r + rng.range(-0.8, 0.8)), archetype, faces: { x: 0, z: 0 } });
      });
    });
  }
  return {
    airlocks: Array.from({ length: TRIBUTE.airlocks }, (_, i) => ({ ...onCircle(i * QUARTER, DECK.airlock.at), angle: i * QUARTER })),
    racks: Array.from({ length: TRIBUTE.airlocks }, (_, i) => ({ ...onCircle((i + 0.5) * QUARTER, TRIBUTE.racks.at), angle: (i + 0.5) * QUARTER })),
    start: onCircle(0, TRIBUTE.startAt),
  };
}
