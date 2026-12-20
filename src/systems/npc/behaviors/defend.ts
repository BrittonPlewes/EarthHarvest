import { dist2d } from '../../../core/math';
import { seesShip } from '../stimuli';
import { headFor } from './steer';
import type { Behavior } from './types';

/** Comes this much closer than the gun's reach before taking a stand. */
const STAND = 0.85;

/** Point a gun at the ship, as a warning. */
export const takeAim: Behavior = ({ person, archetype, world }) => {
  const { npc, pos } = person;
  if (!archetype.gun || !seesShip(person, world)) return false;
  npc.wander.target = null;
  npc.reloadSec = archetype.gun.aimSec;
  npc.yaw = Math.atan2(world.ship.x - pos.x, world.ship.z - pos.z);
  npc.gesture = 'aim';
  return true;
};

/** Run into range, then stand and shoot. Stays near home, so there is a way to get away. */
export const defend: Behavior = ({ person, archetype, world, rng, dt }) => {
  const { npc, pos } = person;
  const { gun } = archetype;
  if (!gun || !seesShip(person, world)) return false;
  npc.wander.target = null;
  const distance = dist2d(pos, world.ship);
  if (distance > gun.range * STAND && dist2d(npc.home, world.ship) < gun.guardRadius) {
    headFor(person, world.ship, archetype.runSpeed, world);
    return true;
  }
  npc.yaw = Math.atan2(world.ship.x - pos.x, world.ship.z - pos.z);
  npc.gesture = 'aim';
  if (distance > gun.range) return true;
  npc.reloadSec -= dt;
  if (npc.reloadSec > 0) return true;
  npc.reloadSec = gun.everySec * rng.range(0.85, 1.15);
  world.shoot(pos, gun);
  return true;
};
