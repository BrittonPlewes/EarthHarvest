import { NPC_BODY } from '../../../config/npcs';
import { clamp } from '../../../core/math';
import { headFor } from './steer';
import type { Behavior } from './types';

/** Stroll to a random spot near home, stand around for a bit, repeat. */
export const wander: Behavior = ({ person, archetype, rng, world, dt }) => {
  const { npc, pos } = person;
  const w = npc.wander;
  const { halfSize } = world;
  if (!w.target) {
    w.waitSec -= dt;
    if (w.waitSec > 0) return true;
    const angle = rng.range(0, Math.PI * 2);
    const r = Math.sqrt(rng.next()) * archetype.wanderRadius;
    const spot = {
      x: clamp(npc.home.x + Math.cos(angle) * r, -halfSize, halfSize),
      z: clamp(npc.home.z + Math.sin(angle) * r, -halfSize, halfSize),
    };
    w.target = world.terrain.pushOut(spot, NPC_BODY.mesaMargin);
    w.walkSec = 0;
  }
  const dx = w.target.x - pos.x;
  const dz = w.target.z - pos.z;
  const dist = Math.hypot(dx, dz);
  w.walkSec += dt;
  // The timeout covers people who are stuck behind a rock.
  if (dist < NPC_BODY.arriveDistance || w.walkSec > NPC_BODY.wanderTimeoutSec) {
    w.target = null;
    w.waitSec = rng.range(...archetype.pauseSec);
    return true;
  }
  headFor(person, w.target, archetype.walkSpeed, world);
  return true;
};
