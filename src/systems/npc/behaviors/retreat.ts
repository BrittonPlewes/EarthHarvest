import { dist2d } from '../../../core/math';
import { nearestShelter } from '../shelters';
import { seesShip } from '../stimuli';
import { headFor } from './steer';
import type { Behavior } from './types';

/** How near to a shelter feels close enough, beyond its doorway. */
const DOORSTEP = 0.8;
/** Between a walk (0) and a run (1). */
const HURRY = 0.35;

/** Nervously edge toward shelter, or away from the ship, without running yet. */
export const retreat: Behavior = ({ person, archetype, world }) => {
  if (!seesShip(person, world)) return false;
  const { pos, npc } = person;
  const speed = archetype.walkSpeed + (archetype.runSpeed - archetype.walkSpeed) * HURRY;
  const found = nearestShelter(pos, world.shelters, archetype.shelterRange);
  if (found) {
    const { shelter, distance } = found;
    if (distance <= shelter.enterRadius + DOORSTEP) return false; // wait by the door
    headFor(person, shelter, speed, world);
    return true;
  }
  if (Math.max(Math.abs(pos.x), Math.abs(pos.z)) > world.halfSize - DOORSTEP) return false;
  const d = dist2d(pos, world.ship) || 1;
  npc.wish = { x: ((pos.x - world.ship.x) / d) * speed, z: ((pos.z - world.ship.z) / d) * speed };
  return true;
};
