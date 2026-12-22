import { dist2d } from '../../../core/math';
import { headFor } from './steer';
import type { Behavior } from './types';

/** Comes this much closer than the gun's reach before taking a stand. */
const STAND = 0.85;
/** Nobody runs further out than this. */
const ROOM = 66;
/** Those within this distance of the ship look up at it instead of at the middle. */
const NOTICE = 14;

/** On board the mothership, before the trap: bows to the ship and to the core, in waves that run around the hall. */
export const honor: Behavior = ({ person, world }) => {
  const { npc, pos } = person;
  const at = dist2d(pos, world.ship) < NOTICE ? world.ship : (npc.faces ?? world.ship);
  npc.yaw = Math.atan2(at.x - pos.x, at.z - pos.z);
  npc.gesture = 'bow';
  return true;
};

/** Takes aim and waits for the word. */
export const present: Behavior = ({ person, world }) => {
  const { npc, pos } = person;
  npc.yaw = Math.atan2(world.ship.x - pos.x, world.ship.z - pos.z);
  npc.gesture = 'aim';
  return true;
};

/** For those without a gun: runs around in a panic, a new way every few seconds, but not under the ship. */
export const scatter: Behavior = ({ person, archetype, world, rng, dt }) => {
  const { npc, pos } = person;
  npc.wander.walkSec -= dt;
  if (!npc.wander.target || npc.wander.walkSec <= 0 || dist2d(npc.wander.target, pos) < 1.5) {
    const a = Math.atan2(pos.x - world.ship.x, pos.z - world.ship.z) + rng.range(-1.6, 1.6);
    const [x, z] = [pos.x + Math.sin(a) * 14, pos.z + Math.cos(a) * 14];
    // Not into the hull.
    const k = Math.min(1, ROOM / Math.hypot(x, z));
    npc.wander = { ...npc.wander, target: { x: x * k, z: z * k }, walkSec: rng.range(1.5, 4) };
  }
  headFor(person, npc.wander.target!, archetype.runSpeed, world);
  return true;
};

/** Goes after the ship wherever it is on the deck, and shoots. In there, there is nowhere to hide from them. */
export const assail: Behavior = ({ person, archetype, world, rng, dt }) => {
  const { npc, pos } = person;
  const { gun } = archetype;
  if (!gun) return false;
  const distance = dist2d(pos, world.ship);
  if (distance > gun.range * STAND) {
    headFor(person, world.ship, archetype.runSpeed, world);
    return true;
  }
  npc.yaw = Math.atan2(world.ship.x - pos.x, world.ship.z - pos.z);
  npc.gesture = 'aim';
  npc.reloadSec -= dt * world.fury;
  if (npc.reloadSec > 0) return true;
  npc.reloadSec = gun.everySec * rng.range(0.85, 1.15);
  world.shoot(pos, gun);
  return true;
};
