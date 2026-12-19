import { dist2d } from '../../../core/math';
import { seesShip } from '../stimuli';
import { headFor } from './steer';
import type { Behavior } from './types';

/** Close enough to the spot below the ship to stop and wave. */
const ARRIVED = 3;

/** Stroll over to the pretty lights and wave at them. */
export const greet: Behavior = ({ person, archetype, world }) => {
  if (!seesShip(person, world)) return false;
  const { npc, pos } = person;
  npc.wander.target = null;
  if (dist2d(pos, world.ship) > ARRIVED) {
    headFor(person, world.ship, archetype.walkSpeed, world);
    return true;
  }
  npc.gesture = 'wave';
  return true;
};
