import { DISGUISE, DISGUISES, type DisguiseDef, type DisguiseId } from '../config/disguises';
import { getArchetype } from '../config/npcs';
import { getPursuer } from '../config/pursuers';
import type { DisguiseBreak, SimEvent } from '../core/events';
import { clamp01, dist2d } from '../core/math';
import type { Liftable } from '../entities/liftable';
import type { Pursuer } from '../entities/pursuer';
import type { Ship } from '../entities/ship';
import type { Terrain } from '../world/terrain';

export interface DisguiseState {
  /** The one the ship is equipped with, if any. */
  readonly id: DisguiseId | null;
  on: boolean;
  /** 0..1 */
  charge: number;
  /** Seconds until it works again after it was broken. */
  coolSec: number;
  /** The button works once per press. */
  held: boolean;
}

export const createDisguise = (id: DisguiseId | null): DisguiseState => ({ id, on: false, charge: 1, coolSec: 0, held: false });

/** What the ship looks like right now, or null if it looks like itself. */
export const wornBy = (d: DisguiseState): DisguiseDef | null => (d.on && d.id ? DISGUISES[d.id] : null);

export interface DisguiseContext {
  pressed: boolean;
  beam: boolean;
  /** Something hangs in the beam. */
  busy: boolean;
  ship: Ship;
  items: readonly Liftable[];
  pursuers: readonly Pursuer[];
  terrain: Terrain;
  emit: (e: SimEvent) => void;
  dt: number;
}

/** Nobody is fooled by a ship that turns into a cloud before their eyes. */
const isWatched = ({ items, pursuers }: DisguiseContext): boolean =>
  pursuers.some((p) => p.mode === 'chasing' && p.sees) ||
  items.some((i) => i.kind === 'person' && i.npc.mode === 'walking' && i.npc.sickSec === 0 && (i.npc.orders?.aiming || i.npc.gesture === 'aim' || i.npc.gesture === 'film'));

/** Gives the ship away. Does nothing if it looks like itself already. */
export function breakDisguise(d: DisguiseState, why: DisguiseBreak, emit: (e: SimEvent) => void, by?: string): void {
  const worn = wornBy(d);
  if (!worn) return;
  d.on = false;
  if (why !== 'done') d.coolSec = DISGUISE.cooldownSec;
  emit({ type: 'disguise-off', name: worn.name, why, ...(by !== undefined && { by }) });
}

/** The name of somebody who is close enough to see what it really is, or null. */
function whoSeesThrough({ seeThrough }: DisguiseDef, { ship, items, pursuers, terrain }: DisguiseContext): string | null {
  const near = (p: Liftable, skeptic = false): boolean => skeptic && dist2d(p.pos, ship.pos) < seeThrough && !terrain.blocks(p.pos, ship.pos);
  for (const i of items) {
    if (i.kind === 'person' && i.npc.mode === 'walking' && i.npc.sickSec === 0 && near(i, getArchetype(i.npc.archetype).skeptic)) return i.name;
  }
  const car = pursuers.find((p) => (p.mode === 'searching' || p.mode === 'chasing') && !p.loose && p.blindSec === 0 && p.stunSec === 0 && near(p, getPursuer(p.def).skeptic));
  return car?.name ?? null;
}

export function stepDisguise(d: DisguiseState, ctx: DisguiseContext): void {
  const { ship, emit, dt } = ctx;
  if (!d.id) return;
  const def: DisguiseDef = DISGUISES[d.id];
  const press = ctx.pressed && !d.held;
  d.held = ctx.pressed;
  d.coolSec = Math.max(0, d.coolSec - dt);
  d.charge = clamp01(d.charge + (d.on ? -dt / DISGUISE.wearSec : dt / DISGUISE.rechargeSec));
  const speed = Math.hypot(ship.vel.x, ship.vel.z);

  if (d.on) {
    const skeptic = whoSeesThrough(def, ctx);
    const why = ctx.beam ? 'beam' : speed > def.maxSpeed + DISGUISE.slack ? 'moved' : skeptic ? 'skeptic' : d.charge === 0 ? 'empty' : press ? 'done' : null;
    if (why) breakDisguise(d, why, emit, skeptic ?? undefined);
    return;
  }
  if (!press) return;
  const why = ctx.beam || ctx.busy ? 'beam' : isWatched(ctx) ? 'watched' : d.coolSec > 0 || d.charge < DISGUISE.minCharge ? 'charging' : speed > def.maxSpeed ? 'moving' : null;
  if (why) {
    emit({ type: 'disguise-refused', why });
    return;
  }
  d.on = true;
  emit({ type: 'disguise-on', name: def.name });
}
