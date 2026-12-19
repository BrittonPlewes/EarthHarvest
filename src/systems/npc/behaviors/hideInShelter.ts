import { enterShelter } from '../hiding';
import { nearestShelter } from '../shelters';
import { headFor } from './steer';
import type { Behavior } from './types';

/** Run to the nearest shelter that has room, and get inside. */
export const hideInShelter: Behavior = ({ person, archetype, world }) => {
  const found = nearestShelter(person.pos, world.shelters, archetype.shelterRange);
  if (!found) return false;
  const { shelter, distance } = found;
  if (distance <= shelter.enterRadius) {
    enterShelter(person, shelter, world);
    return true;
  }
  headFor(person, shelter, archetype.runSpeed, world);
  return true;
};
