import type RAPIER from '@dimforge/rapier3d-compat';
import { DECK, DRIFT, ESCAPE, type ContainmentConfig } from '../config/containment';
import { getArchetype } from '../config/npcs';
import type { SimEvent } from '../core/events';
import { clamp01, dist2d, lerp, type Quat, type Vec2, type Vec3 } from '../core/math';
import type { Rng } from '../core/rng';
import type { Liftable, PersonEntity } from '../entities/liftable';
import type { Ship } from '../entities/ship';
import { airlockFor, type AirlockSpot, type CellSpot, type ContainmentLayout } from '../world/containment';

export interface Cell extends CellSpot {
  open: boolean;
  people: PersonEntity[];
}
export interface Airlock extends AirlockSpot {
  /** Seconds until it opens, once somebody is in it. */
  cycleSec: number | null;
  /** Seconds that the outer door is still open. */
  openSec: number;
}
/** Somebody who made it out, and where that got them. */
export interface Drifter {
  person: PersonEntity;
  ageSec: number;
  dir: Vec2;
  under: boolean;
  depth: number;
  axis: Vec3;
  spin: number;
}
export interface Containment {
  cells: Cell[];
  airlocks: Airlock[];
  drifters: Drifter[];
  /** Earthlings on board at the start, how many the hive wants back, and how many are gone. Animals don't count. */
  total: number;
  needed: number;
  returned: number;
  lost: number;
  /** Set once the outcome is certain. */
  outroSec: number | null;
}

export interface ContainmentContext {
  world: RAPIER.World;
  items: Liftable[];
  /** Out of the pilot's hands while they hang in the beam. */
  held: readonly Liftable[];
  rng: Rng;
  emit: (e: SimEvent) => void;
  elapsedSec: number;
  dt: number;
}

/** A cow is no earthling, but somebody riding one is. */
export const isEarthling = (archetype: string): boolean => {
  const { species, rider, hive } = getArchetype(archetype);
  return !hive && (!species || rider === true);
};

export function createContainment(layout: ContainmentLayout, config: ContainmentConfig, people: readonly { person: PersonEntity; cell: number }[]): Containment {
  for (const { person } of people) person.npc.contained = true;
  const total = people.filter(({ person }) => isEarthling(person.npc.archetype)).length;
  return {
    cells: layout.cells.map((c, i) => ({ ...c, open: false, people: people.filter((p) => p.cell === i).map((p) => p.person) })),
    airlocks: layout.airlocks.map((a) => ({ ...a, cycleSec: null, openSec: 0 })),
    drifters: [],
    total,
    needed: Math.ceil(total * config.share),
    returned: 0,
    lost: 0,
    outroSec: null,
  };
}

/** How many more may get away before the hive runs out of patience. */
export const toSpare = (c: Containment): number => c.total - c.needed - c.lost;

function openCell(cell: Cell, rng: Rng): void {
  cell.open = true;
  for (const { npc, pos } of cell.people) {
    npc.contained = false;
    npc.escape = {
      delaySec: rng.range(...ESCAPE.noticeSec),
      airlock: airlockFor(pos, rng.next() < ESCAPE.wanderChance, rng.next() < 0.5),
      stops: null,
      next: 0,
      danceSec: rng.range(...ESCAPE.danceEvery),
      waiting: false,
    };
  }
}

/** Sends somebody off into space from an airlock. */
export function blowOut(person: PersonEntity, lock: { angle: number }, rng: Rng): Drifter {
  const aside = lock.angle + rng.range(-0.05, 0.05);
  // Whatever way they tumble, slowly.
  const [a, b] = [rng.range(0, Math.PI * 2), rng.range(-0.6, 0.6)];
  return {
    person,
    ageSec: 0,
    dir: { x: Math.sin(aside), z: Math.cos(aside) },
    under: rng.next() < DRIFT.underShare,
    depth: rng.range(...DRIFT.depth),
    axis: { x: Math.sin(a) * Math.cos(b), y: Math.sin(b), z: Math.cos(a) * Math.cos(b) },
    spin: rng.range(...DRIFT.spin),
  };
}

/** Moves somebody through space. Their body is gone from the physics world, so this is all there is to it. */
export function stepDrifter(d: Drifter, dt: number): void {
  d.ageSec += dt;
  const { person: p, ageSec: t } = d;
  const turned = d.under ? clamp01((t - DRIFT.turnAfterSec) / DRIFT.turnSec) : 0;
  const speed = lerp(DRIFT.out, -DRIFT.under, turned) + DRIFT.blast * Math.exp(-DRIFT.blastFade * t);
  const sinking = clamp01((t - DRIFT.sinkAfterSec) / 2) * clamp01((p.pos.y + d.depth) / 5);
  p.prevPos = p.pos;
  p.prevRot = p.rot;
  p.pos = { x: p.pos.x + d.dir.x * speed * dt, y: p.pos.y - DRIFT.sink * sinking * dt, z: p.pos.z + d.dir.z * speed * dt };
  p.rot = tumble(p.rot, d.axis, d.spin * dt);
}

/** Turned a little further about an axis. */
export function tumble(q: Quat, axis: Vec3, angle: number): Quat {
  const [s, w] = [Math.sin(angle / 2), Math.cos(angle / 2)];
  const [ax, ay, az] = [axis.x * s, axis.y * s, axis.z * s];
  const r = {
    x: w * q.x + ax * q.w + ay * q.z - az * q.y,
    y: w * q.y - ax * q.z + ay * q.w + az * q.x,
    z: w * q.z + ax * q.y - ay * q.x + az * q.w,
    w: w * q.w - ax * q.x - ay * q.y - az * q.z,
  };
  const length = Math.hypot(r.x, r.y, r.z, r.w) || 1;
  return { x: r.x / length, y: r.y / length, z: r.z / length, w: r.w / length };
}

/** Cells giving way, airlocks opening, and those who went through them. */
export function stepContainment(c: Containment, ctx: ContainmentContext): void {
  const { items, rng, emit, dt } = ctx;
  for (const cell of c.cells) {
    if (cell.open || ctx.elapsedSec < cell.failsAt) continue;
    openCell(cell, rng);
    emit({ type: 'cell-failed', left: c.cells.filter((o) => !o.open).length });
  }
  for (const lock of c.airlocks) {
    lock.openSec = Math.max(0, lock.openSec - dt);
    const inside = items.filter(
      (i): i is PersonEntity => i.kind === 'person' && i.npc.escape !== null && !ctx.held.includes(i) && i.npc.mode !== 'lifted' && dist2d(i.pos, lock) < DECK.airlock.radius,
    );
    const waiting = inside.some((p) => p.npc.escape!.waiting);
    if (!waiting) lock.cycleSec = null;
    else if (lock.cycleSec === null) {
      if (lock.openSec > 0) continue;
      lock.cycleSec = ESCAPE.cycleSec;
      emit({ type: 'airlock-cycling' });
    } else if ((lock.cycleSec -= dt) <= 0) {
      lock.cycleSec = null;
      lock.openSec = ESCAPE.openSec;
      for (const p of inside) {
        items.splice(items.indexOf(p), 1);
        ctx.world.removeRigidBody(p.body);
        // Waving their arms and legs, as anybody would.
        p.npc.mode = 'falling';
        p.npc.escape = null;
        c.drifters.push(blowOut(p, lock, rng));
      }
      const people = inside.filter((p) => isEarthling(p.npc.archetype)).length;
      const first = c.lost === 0 && people > 0;
      c.lost += people;
      emit({ type: 'escaped', people, animals: inside.length - people, first });
    }
  }
  for (const d of c.drifters) stepDrifter(d, dt);
  c.drifters = c.drifters.filter((d) => d.ageSec < DRIFT.goneAfterSec);
  // Certain once everyone is accounted for, or too many are gone.
  if (c.outroSec === null && (toSpare(c) < 0 || c.returned + c.lost >= c.total)) c.outroSec = ESCAPE.outroSec;
  if (c.outroSec !== null) c.outroSec -= dt;
}

/** Keeps the ship above the round deck. */
export function stayOnDeck(ship: Ship): void {
  const r = Math.hypot(ship.pos.x, ship.pos.z);
  if (r <= DECK.shipReach) return;
  const out = { x: ship.pos.x / r, z: ship.pos.z / r };
  ship.pos.x = out.x * DECK.shipReach;
  ship.pos.z = out.z * DECK.shipReach;
  const speed = ship.vel.x * out.x + ship.vel.z * out.z;
  if (speed <= 0) return;
  ship.vel.x -= out.x * speed;
  ship.vel.z -= out.z * speed;
}
