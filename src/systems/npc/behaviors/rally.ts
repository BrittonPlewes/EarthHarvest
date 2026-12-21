import type { Behavior } from './types';

/** How fast they turn back toward what they came to see. */
const TURN = 2.5;

/** While standing about, face the stage (or, on it, the crowd), and if they have a megaphone, shout into it. The next behavior still runs. */
export const rally: Behavior = ({ person, archetype, dt }) => {
  const { npc, pos } = person;
  if (npc.wander.target) return false;
  if (npc.faces) {
    const want = Math.atan2(npc.faces.x - pos.x, npc.faces.z - pos.z);
    const d = Math.atan2(Math.sin(want - npc.yaw), Math.cos(want - npc.yaw));
    npc.yaw += Math.max(-TURN * dt, Math.min(TURN * dt, d));
  }
  if (archetype.look.gear?.includes('megaphone')) npc.gesture = 'shout';
  return false;
};
