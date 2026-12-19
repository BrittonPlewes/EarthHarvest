import { seesShip } from '../stimuli';
import type { Behavior } from './types';

const CYCLE_SEC = 3.2;
const LOOK_SEC = 1.5;

/** Stop for a look at the ship every few seconds, and otherwise carry on. */
export const glance: Behavior = ({ person, world, dt }) => {
  const { npc, pos } = person;
  npc.timer = (Math.max(0, npc.timer) + dt) % CYCLE_SEC;
  if (npc.timer > LOOK_SEC || !seesShip(person, world)) return false;
  npc.yaw = Math.atan2(world.ship.x - pos.x, world.ship.z - pos.z);
  return true;
};
