import { DECK, ESCAPE } from '../../../config/containment';
import { dist2d } from '../../../core/math';
import { escapeRoute, onCircle } from '../../../world/containment';
import type { Behavior } from './types';

/** On board the mothership: run (or stroll, or dance) to an airlock, and wait for it to open. */
export const escape: Behavior = ({ person, archetype, rng, dt }) => {
  const { npc, pos } = person;
  const run = npc.escape;
  if (!run) return false;
  if (run.delaySec > 0) {
    run.delaySec -= dt;
    return true;
  }
  const calm = npc.level === 'aware' ? undefined : ESCAPE.calm[npc.archetype];
  if (calm !== undefined && ESCAPE.dancers.includes(npc.archetype) && !run.waiting) {
    run.danceSec -= dt;
    if (run.danceSec < 0) {
      npc.gesture = 'dance';
      if (run.danceSec < -rng.range(...ESCAPE.danceSec)) run.danceSec = rng.range(...ESCAPE.danceEvery);
      return true;
    }
  }
  if (!run.stops) {
    run.stops = escapeRoute(pos, run.airlock);
    run.next = 0;
  }
  const { stops } = run;
  while (run.next < stops.length - 1 && dist2d(stops[run.next]!, pos) < ESCAPE.arrive) run.next++;
  const last = run.next === stops.length - 1;
  const goal = stops[run.next]!;
  const d = dist2d(goal, pos);
  if (last && d < DECK.airlock.radius * 0.8) {
    run.waiting = true;
    // Those in front move up, to make room for the next.
    if (d < DECK.airlock.radius * 0.45) {
      const door = onCircle(Math.atan2(goal.x, goal.z), DECK.hull);
      npc.yaw = Math.atan2(door.x - pos.x, door.z - pos.z);
      if (calm !== undefined) npc.gesture = 'wave';
      return true;
    }
  }
  const speed = archetype.runSpeed * (calm ?? ESCAPE.runShare);
  npc.wish = { x: ((goal.x - pos.x) / (d || 1)) * speed, z: ((goal.z - pos.z) / (d || 1)) * speed };
  return true;
};
