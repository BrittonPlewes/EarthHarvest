import { dist2d } from '../../../core/math';
import type { Behavior } from './types';

const EDGE_MARGIN = 4;

/** Run directly away from the ship, sliding along the edge of the map if cornered. */
export const fleeShip: Behavior = ({ person, archetype, world }) => {
  const { pos, npc } = person;
  const d = dist2d(pos, world.ship) || 1;
  const wish = { x: (pos.x - world.ship.x) / d, z: (pos.z - world.ship.z) / d };
  const limit = world.halfSize - EDGE_MARGIN;
  if (Math.abs(pos.x) > limit && wish.x * pos.x > 0) wish.x = 0;
  if (Math.abs(pos.z) > limit && wish.z * pos.z > 0) wish.z = 0;
  npc.wish = { x: wish.x * archetype.runSpeed, z: wish.z * archetype.runSpeed };
  return true;
};
