import type { Behavior } from './types';
import { wander } from './wander';

/** Amble from one tasty spot to the next, head down in between. */
export const graze: Behavior = (ctx) => {
  wander(ctx);
  const { npc } = ctx.person;
  if (!npc.wander.target) npc.gesture = 'graze';
  return true;
};
