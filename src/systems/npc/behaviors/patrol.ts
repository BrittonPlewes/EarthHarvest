import type { Behavior } from './types';
import { stroll } from './wander';

/** How fast they look from side to side at each stop, and how far. */
const SWEEP = { speed: 1.6, turn: 1.3 } as const;

/** Walk the same round over and over, with a good look around at every stop. For those who were given a route. */
export const patrol: Behavior = (ctx) => {
  const { person, dt } = ctx;
  const { npc } = person;
  const { route } = npc;
  if (!route) return false;
  stroll(ctx, () => {
    const stop = route.stops[route.next]!;
    route.next = (route.next + 1) % route.stops.length;
    return stop;
  });
  if (!npc.wander.target) npc.yaw += Math.cos(npc.wander.waitSec * SWEEP.speed) * SWEEP.turn * dt;
  return true;
};
