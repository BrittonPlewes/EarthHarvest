import type { Behavior } from './types';
import { stroll } from './wander';

/** How fast they look from side to side at each stop, and how far. */
const SWEEP = { speed: 1.6, turn: 1.3 } as const;

/** Walk the same round over and over, with a good look around at every stop. For those who were given a route. */
export const patrol: Behavior = (ctx) => {
  const { person, dt } = ctx;
  const { npc } = person;
  const { route } = npc;
  if (!route || (route.once && route.next >= route.stops.length && !npc.wander.target)) return false;
  // A march keeps moving.
  if (route.once && !npc.wander.target) npc.wander.waitSec = Math.min(npc.wander.waitSec, 0.3);
  stroll(ctx, () => {
    const stop = route.stops[Math.min(route.next, route.stops.length - 1)]!;
    route.next = route.once ? route.next + 1 : (route.next + 1) % route.stops.length;
    return stop;
  });
  if (route.once) return true;
  if (!npc.wander.target) npc.yaw += Math.cos(npc.wander.waitSec * SWEEP.speed) * SWEEP.turn * dt;
  return true;
};
