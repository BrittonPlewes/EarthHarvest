import type RAPIER from '@dimforge/rapier3d-compat';
import { DECK, DRIFT } from '../config/containment';
import { TRIBUTE, type TributeConfig } from '../config/tribute';
import { getArchetype } from '../config/npcs';
import type { SimEvent } from '../core/events';
import { clamp, dist2d, type Vec2, type Vec3 } from '../core/math';
import type { Rng } from '../core/rng';
import type { Liftable, PersonEntity } from '../entities/liftable';
import type { Ship } from '../entities/ship';
import type { Town } from '../entities/structure';
import type { AirlockSpot } from '../world/containment';
import type { TributeLayout } from '../world/tribute';
import { blowOut, stepDrifter, tumble, type Drifter } from './containment';

/**
 * invited: everybody bows, and the ship is called to the middle. held: the cage is shut. fight: the cage broke.
 * doomed: all airlocks are open and the ship has to get out. free: outside, flying off by itself.
 */
export type TributePhase = 'invited' | 'held' | 'fight' | 'doomed' | 'free';

export interface TributeLock extends AirlockSpot {
  hits: number;
  /** Seconds since it was blown open, or null while it holds. */
  openSec: number | null;
}
/** Somebody on their way out through an open airlock. */
interface Swept {
  person: PersonEntity;
  lock: TributeLock;
  /** Until the pull gets to them. They are still on the deck meanwhile. */
  delaySec: number;
  /** Set once their feet have left the floor. */
  flight: { speed: number; axis: Vec3; spin: number } | null;
}
export interface Tribute {
  phase: TributePhase;
  /** Seconds since this phase began. */
  phaseSec: number;
  airlocks: TributeLock[];
  racks: (Vec2 & { angle: number; refillSec: number })[];
  swept: Swept[];
  drifters: Drifter[];
  /** Explosions it takes to open an airlock. */
  hits: number;
  /** The way the ship leaves, once it does. */
  way: number;
  /** The mothership is gone. */
  exploded: boolean;
  rumbleSec: number;
  /** Every explosion before this one has been looked at. */
  nextBurst: number;
}

export interface TributeContext {
  world: RAPIER.World;
  items: Liftable[];
  held: readonly Liftable[];
  town: Town;
  ship: Ship;
  rng: Rng;
  emit: (e: SimEvent) => void;
  addCanister: (at: Vec2) => void;
  /** Lets a guard fall from this height. */
  dropGuard: (archetype: string, at: Vec3) => void;
  dt: number;
}

export const createTribute = (layout: TributeLayout, config: TributeConfig): Tribute => ({
  phase: 'invited',
  phaseSec: 0,
  airlocks: layout.airlocks.map((a) => ({ ...a, hits: 0, openSec: null })),
  racks: layout.racks.map((r) => ({ ...r, refillSec: 0 })),
  swept: [],
  drifters: [],
  hits: config.hits,
  way: 0,
  exploded: false,
  rumbleSec: 0,
  nextBurst: 0,
});

export const blownOpen = (t: Tribute): number => t.airlocks.filter((a) => a.openSec !== null).length;
/** How fast the guards shoot, compared to when it began. */
export const furyOf = (t: Tribute | null): number => (t ? 1 + TRIBUTE.fury * blownOpen(t) : 1);
/** Whether canisters are there to be picked up, and guards can be thrown out of the hold. */
export const isFighting = (t: Tribute): boolean => t.phase === 'fight' || t.phase === 'doomed';
/** Everybody who is in the air on the way out, or outside. They are no longer among the things on the deck. */
export const adrift = (t: Tribute): PersonEntity[] => [...t.swept.filter((s) => s.flight).map((s) => s.person), ...t.drifters.map((d) => d.person)];

const angleOf = (p: Vec2): number => Math.atan2(p.x, p.z);
const gapBetween = (a: number, b: number): number => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
const isPerson = (i: Liftable): i is PersonEntity => i.kind === 'person';

function enter(t: Tribute, phase: TributePhase): void {
  t.phase = phase;
  t.phaseSec = 0;
}

/** The guards drop the act. */
function arm(items: readonly Liftable[], stance: 'aim' | 'fight', rng: Rng): void {
  for (const p of items) {
    if (!isPerson(p) || p.npc.guard === null) continue;
    p.npc.guard = stance;
    // They don't all fire at once.
    p.npc.reloadSec = rng.range(0.4, 1) * (getArchetype(p.npc.archetype).gun?.everySec ?? 1);
  }
}

function sweep(t: Tribute, person: PersonEntity, lock: TributeLock, delaySec: number): void {
  if (!t.swept.some((s) => s.person === person)) t.swept.push({ person, lock, delaySec, flight: null });
}

function open(t: Tribute, lock: TributeLock, ctx: TributeContext): void {
  lock.openSec = 0;
  let people = 0;
  for (const p of ctx.items) {
    if (!isPerson(p) || ctx.held.includes(p) || gapBetween(angleOf(p.pos), lock.angle) > Math.PI / TRIBUTE.airlocks) continue;
    people++;
    sweep(t, p, lock, dist2d(p.pos, lock) / TRIBUTE.vent.spread + ctx.rng.range(0, 0.35));
  }
  const left = t.airlocks.length - blownOpen(t);
  ctx.emit({ type: 'airlock-blown', left, people });
  if (left === 0) return;
  const { archetype, count, at, height } = TRIBUTE.reserves;
  for (let i = 0; i < count; i++) {
    const a = lock.angle + Math.PI + ((i + 0.5) / count - 0.5) * Math.PI * 1.4;
    ctx.dropGuard(archetype, { x: Math.sin(a) * at, y: height + ctx.rng.range(0, 3), z: Math.cos(a) * at });
  }
}

/** Carries people across the deck and out through the gap. */
function stepSwept(t: Tribute, { world, items, held, rng, dt }: TributeContext): void {
  const { accel, maxSpeed, hop, spin } = TRIBUTE.vent;
  t.swept = t.swept.filter((s) => {
    const { person: p, lock } = s;
    if (!s.flight) {
      // Taken up by the beam just in time, or already in the hold.
      if (held.includes(p) || !items.includes(p)) return false;
      if ((s.delaySec -= dt) > 0) return true;
      items.splice(items.indexOf(p), 1);
      world.removeRigidBody(p.body);
      p.npc.mode = 'falling';
      const a = rng.range(0, Math.PI * 2);
      s.flight = { speed: 3, axis: { x: Math.sin(a), y: 0, z: Math.cos(a) }, spin: rng.range(...spin) };
    }
    const door = { x: Math.sin(lock.angle) * DECK.floor, z: Math.cos(lock.angle) * DECK.floor };
    const d = dist2d(door, p.pos);
    const speed = (s.flight.speed = Math.min(maxSpeed, s.flight.speed + accel * dt));
    p.prevPos = p.pos;
    p.prevRot = p.rot;
    if (d <= speed * dt * 1.5) {
      t.drifters.push({ ...blowOut(p, lock, rng), ageSec: 0 });
      return false;
    }
    // Over the wall, if it is in between.
    const height = 1.5 + hop * Math.exp(-(((Math.hypot(p.pos.x, p.pos.z) - DECK.wall.at) / 5) ** 2));
    p.pos = { x: p.pos.x + ((door.x - p.pos.x) / d) * speed * dt, y: p.pos.y + clamp(height - p.pos.y, -9 * dt, 9 * dt), z: p.pos.z + ((door.z - p.pos.z) / d) * speed * dt };
    p.rot = tumble(p.rot, s.flight.axis, s.flight.spin * dt);
    return true;
  });
  for (const d of t.drifters) stepDrifter(d, dt);
  t.drifters = t.drifters.filter((d) => d.ageSec < DRIFT.goneAfterSec);
}

const besides = (r: Tribute['racks'][number]): Vec2[] => [-1, 1].map((k) => ({ x: r.x + Math.cos(r.angle) * k * TRIBUTE.racks.apart, z: r.z - Math.sin(r.angle) * k * TRIBUTE.racks.apart }));

/** The cage is gone: everybody shoots, and the canisters come up. */
function startFight(t: Tribute, early: boolean, { items, rng, emit, addCanister }: TributeContext): void {
  enter(t, 'fight');
  arm(items, 'fight', rng);
  for (const r of t.racks) for (const p of besides(r)) addCanister(p);
  emit({ type: 'trap-sprung', early });
}

/** Brings up new canisters where there are too few. */
function stepRacks(t: Tribute, { items, held, addCanister, dt }: TributeContext): void {
  const { stock, everySec, clear, apart } = TRIBUTE.racks;
  for (const r of t.racks) {
    const here = items.filter((i) => i.kind === 'prop' && !held.includes(i) && dist2d(i.pos, r) < clear).length;
    if (here >= stock) r.refillSec = everySec;
    else if ((r.refillSec -= dt) <= 0) {
      r.refillSec = everySec;
      // Side by side, on whichever side is free.
      addCanister(besides(r).find((p) => !items.some((i) => dist2d(i.pos, p) < apart)) ?? r);
    }
  }
}

function rumble(t: Tribute, { town, rng, emit, dt }: TributeContext): void {
  if (t.exploded || (t.rumbleSec -= dt) > 0) return;
  t.rumbleSec = rng.range(...TRIBUTE.rumbleEvery);
  const [a, r] = [rng.range(0, Math.PI * 2), DECK.shipReach * Math.sqrt(rng.next())];
  town.bursts.push({ id: town.nextBurst++, kind: 'explosion', pos: { x: Math.sin(a) * r, y: 1, z: Math.cos(a) * r }, size: rng.range(3, 6), ageSec: 0 });
  emit({ type: 'rumble' });
}

/** Runs after everything else in a step has moved. */
export function stepTribute(t: Tribute, ctx: TributeContext): void {
  const { ship, items, held, town, rng, emit, dt } = ctx;
  t.phaseSec += dt;
  const fromCore = Math.hypot(ship.pos.x, ship.pos.z);
  if (t.phase === 'invited') {
    if (held.length > 0) {
      // The pilot struck first.
      startFight(t, true, ctx);
    } else if (fromCore < TRIBUTE.core.radius * 0.6) {
      enter(t, 'held');
      emit({ type: 'tribute-paid' });
    }
  } else if (t.phase === 'held') {
    arm(items, 'aim', rng);
    if (t.phaseSec >= TRIBUTE.heldSec) {
      startFight(t, false, ctx);
    }
  }
  if (t.phase === 'fight') {
    stepRacks(t, ctx);
    for (const b of town.bursts) {
      if (b.kind !== 'explosion' || b.id < t.nextBurst) continue;
      const lock = t.airlocks.find((a) => a.openSec === null && dist2d(a, b.pos) < TRIBUTE.hitRadius);
      if (!lock) continue;
      if (++lock.hits >= t.hits) open(t, lock, ctx);
      else emit({ type: 'airlock-cracked' });
    }
    t.nextBurst = town.nextBurst;
    if (blownOpen(t) === t.airlocks.length) {
      enter(t, 'doomed');
      emit({ type: 'core-failing' });
    }
  }
  for (const lock of t.airlocks) {
    if (lock.openSec === null) continue;
    lock.openSec += dt;
    for (const p of items) if (isPerson(p) && !held.includes(p) && dist2d(p.pos, lock) < TRIBUTE.vent.reach) sweep(t, p, lock, 0);
  }
  stepSwept(t, ctx);
  if (t.phase === 'doomed') {
    rumble(t, ctx);
    // Nobody is left behind on a ship that is falling apart.
    for (const p of items) {
      if (!isPerson(p) || held.includes(p)) continue;
      sweep(t, p, t.airlocks.reduce((a, b) => (dist2d(b, p.pos) < dist2d(a, p.pos) ? b : a)), rng.range(0, 2));
    }
    if (fromCore > DECK.hull || t.phaseSec > TRIBUTE.doomSec) {
      t.way = t.airlocks.reduce((a, b) => (dist2d(b, ship.pos) < dist2d(a, ship.pos) ? b : a)).angle;
      enter(t, 'free');
      emit({ type: 'got-out' });
    }
  } else if (t.phase === 'free') {
    rumble(t, ctx);
    if (!t.exploded && t.phaseSec >= TRIBUTE.away.blastAfterSec) {
      t.exploded = true;
      emit({ type: 'mothership-exploded' });
    }
  }
}

/** Where the ship may go: not out of the cage, and through the hull only once its airlocks are open. */
export function holdShip(t: Tribute, ship: Ship, dt: number): void {
  const r = Math.hypot(ship.pos.x, ship.pos.z);
  const a = angleOf(ship.pos);
  if (t.phase === 'free') {
    // Out through the gap, and away from it all.
    const { speed, accel, climb } = TRIBUTE.away;
    const dir = { x: Math.sin(t.way), z: Math.cos(t.way) };
    const ease = Math.min(1, dt * 3);
    const off = r > DECK.hull ? { x: 0, z: 0 } : { x: dir.x * r - ship.pos.x, z: dir.z * r - ship.pos.z };
    const v = Math.min(speed, Math.max(0, ship.vel.x * dir.x + ship.vel.z * dir.z) + accel * dt);
    ship.vel.x += (dir.x * v + off.x * 2 - ship.vel.x) * ease;
    ship.vel.z += (dir.z * v + off.z * 2 - ship.vel.z) * ease;
    ship.prevPos = { ...ship.pos };
    ship.pos = { x: ship.pos.x + ship.vel.x * dt, y: ship.pos.y + climb * dt, z: ship.pos.z + ship.vel.z * dt };
    return;
  }
  const inGap = t.phase === 'doomed' && t.airlocks.find((l) => gapBetween(l.angle, a) < TRIBUTE.gap);
  const reach = t.phase === 'held' ? TRIBUTE.core.radius * 0.6 : inGap ? Infinity : DECK.shipReach;
  if (r <= reach) return;
  const out = { x: ship.pos.x / r, z: ship.pos.z / r };
  ship.pos.x = out.x * reach;
  ship.pos.z = out.z * reach;
  const speed = ship.vel.x * out.x + ship.vel.z * out.z;
  if (speed <= 0) return;
  ship.vel.x -= out.x * speed;
  ship.vel.z -= out.z * speed;
  // Pushing against the hull beside a gap slides the ship along to it.
  const near = t.phase === 'doomed' && t.airlocks.find((l) => gapBetween(l.angle, a) < TRIBUTE.guide);
  if (!near) return;
  const side = Math.sign(Math.sin(near.angle - a));
  ship.pos.x += Math.cos(a) * side * 9 * dt;
  ship.pos.z -= Math.sin(a) * side * 9 * dt;
}
