import type { Behavior } from './types';

/** Sway to the music whenever there is nowhere to stroll to. The next behavior still runs. */
export const dance: Behavior = ({ person }) => {
  if (!person.npc.wander.target) person.npc.gesture = 'dance';
  return false;
};
