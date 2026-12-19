import { SHELTERS } from '../config/props';
import { getPursuer } from '../config/pursuers';
import { dist2d } from '../core/math';
import type { PersonEntity } from '../entities/liftable';
import type { Pursuer } from '../entities/pursuer';
import { leaveShelter } from './npc/hiding';
import type { Shelter } from './npc/npcWorld';
import type { PursuitContext, PursuitState } from './pursuit';
import { enlist } from './vehicles';

/**
 * When somebody runs into a shelter where enough of the right people already sit,
 * they grab their guns and set off in a pickup parked outside. Without a pickup
 * they stay put, so taking it away in time stops them.
 */
export function stepMilitia(state: PursuitState, shelters: readonly Shelter[], ctx: PursuitContext): void {
  for (const s of shelters) {
    const rally = SHELTERS[s.kind]?.rally;
    if (!rally) continue;
    const runner = s.entered;
    s.entered = null;
    const ride = state.pursuers.find((p) => p.mode === 'parked' && p.air === 'grounded' && dist2d(p.pos, s) < rally.range);
    const regulars = ctx.items.filter(
      (i): i is PersonEntity => i.kind === 'person' && i.npc.shelter === s && i !== runner && i.npc.archetype === rally.archetype,
    );
    if (s.rallySec === null) {
      if (!runner || !ride || regulars.length < rally.minimum) continue;
      s.rallySec = 0;
      ctx.emit({ type: 'militia-rallying', place: s.name });
      continue;
    }
    if (!ride) {
      s.rallySec = null;
      ctx.emit({ type: 'militia-foiled' });
      continue;
    }
    s.rallySec += ctx.dt;
    if (s.rallySec < rally.readySec) continue;
    s.rallySec = null;
    setOff(state, regulars, ride, ctx);
  }
}

/** They come out of the door and climb into the pickup, or open fire right away if the ship is there. */
function setOff(state: PursuitState, regulars: PersonEntity[], ride: Pursuer, ctx: PursuitContext): void {
  const { crew } = getPursuer(ride.def);
  for (const person of regulars.slice(0, crew.count)) {
    leaveShelter(person);
    enlist(ride, person);
  }
  ride.mode = 'searching';
  ride.goal = { x: ctx.ship.pos.x, z: ctx.ship.pos.z };
  state.lastKnown = { ...ride.goal };
  ctx.emit({ type: 'militia-formed' });
}
