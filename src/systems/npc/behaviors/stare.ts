import { seesShip } from '../stimuli';
import type { Behavior } from './types';

const LOOK_SEC: [number, number] = [0.6, 1.6];

/** Stand still and watch the ship, or look around anxiously if it is out of sight. */
export const stare: Behavior = ({ person, world, rng, dt }) => {
  const { npc, pos } = person;
  npc.wander.target = null;
  if (seesShip(person, world)) {
    npc.yaw = Math.atan2(world.ship.x - pos.x, world.ship.z - pos.z);
    return true;
  }
  npc.timer -= dt;
  if (npc.timer <= 0) {
    npc.timer = rng.range(...LOOK_SEC);
    npc.yaw += rng.range(-2, 2);
  }
  return true;
};
