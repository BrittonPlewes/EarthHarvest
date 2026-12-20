import { NPC_BODY } from '../../../config/npcs';
import { clamp, type Vec2 } from '../../../core/math';
import { headFor } from './steer';
import type { Behavior, BehaviorContext } from './types';

/** Walk to a spot, stand around for a bit, and go to the next one. */
export function stroll({ person, archetype, rng, world, dt }: BehaviorContext, nextSpot: () => Vec2): void {
  const { npc, pos } = person;
  const w = npc.wander;
  if (!w.target) {
    w.waitSec -= dt;
    if (w.waitSec > 0) return;
    w.target = world.terrain.pushOut(nextSpot(), NPC_BODY.mesaMargin);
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
    return;
  }
  headFor(person, w.target, archetype.walkSpeed, world);
}

/** Stroll between random spots near home. */
export const wander: Behavior = (ctx) => {
  const { rng, world } = ctx;
  const { home, roam } = ctx.person.npc;
  stroll(ctx, () => {
    const angle = rng.range(0, Math.PI * 2);
    const r = Math.sqrt(rng.next()) * roam;
    return {
      x: clamp(home.x + Math.cos(angle) * r, -world.halfSize, world.halfSize),
      z: clamp(home.z + Math.sin(angle) * r, -world.halfSize, world.halfSize),
    };
  });
  return true;
};
