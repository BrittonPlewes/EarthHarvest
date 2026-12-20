import { dist2d } from '../../../core/math';
import { seesShip } from '../stimuli';
import { headFor } from './steer';
import type { Behavior } from './types';

/** Goes to have a look at anything strange in the sky, whether it is the ship or an odd little cloud. */
export const investigate: Behavior = ({ person, archetype, world }) => {
  const { npc, pos } = person;
  const { ship, disguise } = world;
  const distance = dist2d(pos, ship);
  const odd = disguise !== null && distance < disguise.notice && !world.terrain.blocks(pos, ship);
  if (!odd && !seesShip(person, world)) return false;
  npc.wander.target = null;
  headFor(person, ship, odd ? archetype.walkSpeed : archetype.runSpeed, world);
  return true;
};

/** Stands and films the ship. Once there is enough on tape, it goes straight to the authorities. */
export const film: Behavior = ({ person, archetype, world, dt }) => {
  const { npc, pos } = person;
  const { camera } = archetype;
  if (!camera || !seesShip(person, world) || dist2d(pos, world.ship) > camera.range) {
    npc.filmSec = Math.min(0, npc.filmSec + dt);
    return false;
  }
  npc.wander.target = null;
  npc.yaw = Math.atan2(world.ship.x - pos.x, world.ship.z - pos.z);
  npc.filmSec += dt;
  // Below zero they are busy sending it.
  if (npc.filmSec > 0) npc.gesture = 'film';
  if (npc.filmSec >= camera.needSec) {
    npc.filmSec = -camera.restSec;
    world.reportCall(pos);
    world.emit({ type: 'filmed', name: person.name });
  }
  return true;
};
