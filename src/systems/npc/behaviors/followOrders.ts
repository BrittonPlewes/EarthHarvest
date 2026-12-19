import { headFor } from './steer';
import type { Behavior } from './types';

/** Go where the pursuit system says, or stand and face the ship. */
export const followOrders: Behavior = ({ person, archetype, world }) => {
  const { npc, pos } = person;
  const goal = npc.orders?.goal;
  if (goal) {
    headFor(person, goal, archetype.runSpeed, world);
  } else {
    npc.yaw = Math.atan2(world.ship.x - pos.x, world.ship.z - pos.z);
  }
  return true;
};
