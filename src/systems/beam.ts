import { BEAM } from '../config/beam';
import type { SimEvent } from '../core/events';
import { dist2d, limitLength } from '../core/math';
import { isReachable, type Liftable } from '../entities/liftable';
import type { Ship } from '../entities/ship';
import { liftSpeed, nextStability } from './beamMath';
import { onNpcLifted, onNpcReleased } from './npc/npcSystem';
import { onVehicleLifted, onVehicleReleased } from './vehicles';

export interface BeamState {
  on: boolean;
  /** Everything in the beam, first caught first. With an upgrade it holds more than one thing at a time. */
  held: Liftable[];
  /** The first of them, or null. */
  target: Liftable | null;
  phase: 'idle' | 'lifting';
  /** 1 = rock solid, 0 = dropped. */
  stability: number;
  /** True while something hangs at the hatch because the hold has no room. */
  blocked: boolean;
  /** After a drop, the beam stays off until the trigger is let go, so it can't catch the same target midair. */
  needsRelease: boolean;
}

export const createBeam = (): BeamState => ({
  on: false,
  held: [],
  target: null,
  phase: 'idle',
  stability: 1,
  blocked: false,
  needsRelease: false,
});

function catchItem(beam: BeamState, item: Liftable, emit: (e: SimEvent) => void): void {
  beam.held.push(item);
  beam.target = beam.held[0] ?? null;
  beam.phase = 'lifting';
  if (item.kind === 'person') onNpcLifted(item);
  if (item.kind === 'vehicle') onVehicleLifted(item);
  item.body.setGravityScale(0, true);
  emit({ type: 'lift-started', name: item.name });
}

/** Lets go of one thing. `falls` is false when it goes aboard instead. */
function letGo(beam: BeamState, item: Liftable, falls: boolean): void {
  beam.held = beam.held.filter((h) => h !== item);
  beam.target = beam.held[0] ?? null;
  if (falls) {
    item.body.setGravityScale(1, true);
    if (item.kind === 'person') onNpcReleased(item);
    if (item.kind === 'vehicle') onVehicleReleased(item);
  }
  if (beam.held.length === 0) {
    beam.phase = 'idle';
    beam.stability = 1;
    beam.blocked = false;
  }
}

/** Lets go of whatever the beam holds. Anything in the air falls. */
export function releaseBeam(beam: BeamState): void {
  for (const item of [...beam.held]) letGo(beam, item, true);
  beam.phase = 'idle';
  beam.stability = 1;
  beam.blocked = false;
}

/** How far the beam reaches to each side. */
export const beamRadius = (ship: Ship): number => BEAM.radius * ship.stats.beamWidth;

/** How many things the beam can hold at once. */
export const beamGrip = (ship: Ship): number => Math.max(1, Math.floor(ship.stats.beamGrip));

function nearest(ship: Ship, items: readonly Liftable[], skip: readonly Liftable[], vehicles: boolean): Liftable | null {
  let best: Liftable | null = null;
  let bestDist = beamRadius(ship);
  for (const item of items) {
    if (!isReachable(item) || skip.includes(item) || (!vehicles && item.kind === 'vehicle')) continue;
    const d = dist2d(item.pos, ship.pos);
    if (d <= bestDist) {
      best = item;
      bestDist = d;
    }
  }
  return best;
}

/**
 * Advances the beam by one step. Returns what reached the hatch and fits
 * aboard, which the caller then moves into the hold.
 */
export function stepBeam(
  beam: BeamState,
  trigger: boolean,
  ship: Ship,
  items: readonly Liftable[],
  fits: (item: Liftable) => boolean,
  emit: (e: SimEvent) => void,
  dt: number,
): Liftable[] {
  if (!trigger) beam.needsRelease = false;
  beam.on = trigger && !beam.needsRelease;
  if (!beam.on) {
    releaseBeam(beam);
    return [];
  }

  // A vehicle fills the beam on its own; anything else can share it, as far as the grip allows.
  const room = beamGrip(ship) - beam.held.length;
  const alone = beam.held.some((h) => h.kind === 'vehicle');
  if (room > 0 && !alone) {
    const found = nearest(ship, items, beam.held, beam.held.length === 0);
    if (found) catchItem(beam, found, emit);
  }
  if (beam.held.length === 0) return [];

  const hauling = beam.target?.kind === 'vehicle' && beam.blocked;
  const { beamStrength, beamSteadiness } = ship.stats;
  const speed = Math.hypot(ship.vel.x, ship.vel.z);
  const safeSpeed = hauling ? BEAM.haulSafeSpeed : BEAM.safeSpeed;
  beam.stability = nextStability(beam.stability, speed, dt, safeSpeed, beamSteadiness);
  if (beam.stability <= 0) {
    for (const item of beam.held) emit({ type: 'dropped', name: item.name });
    releaseBeam(beam);
    beam.on = false;
    beam.needsRelease = true;
    return [];
  }

  const aboard: Liftable[] = [];
  // Sharing the beam slows each of them down a little.
  const share = 1 / (1 + BEAM.sharedSlowdown * (beam.held.length - 1));
  let waiting = false;
  for (const target of [...beam.held]) {
    if (dist2d(target.pos, ship.pos) > beamRadius(ship) * BEAM.slipRadiusFactor) {
      emit({ type: 'dropped', name: target.name });
      letGo(beam, target, true);
      if (beam.held.length === 0) {
        beam.on = false;
        beam.needsRelease = true;
        return aboard;
      }
      continue;
    }
    const hatchY = ship.pos.y - (target.kind === 'vehicle' ? BEAM.vehicleDrop : BEAM.hatchDrop);
    const atHatch = target.pos.y >= hatchY - 0.1;
    if (atHatch && fits(target)) {
      letGo(beam, target, false);
      aboard.push(target);
      continue;
    }
    if (atHatch) {
      waiting = true;
      if (!beam.blocked) emit(target.kind === 'vehicle' ? { type: 'too-heavy', name: target.name } : { type: 'hold-full' });
      beam.blocked = true;
    }
    const pull = limitLength(
      {
        x: (ship.pos.x - target.pos.x) * BEAM.centeringGain,
        z: (ship.pos.z - target.pos.z) * BEAM.centeringGain,
      },
      BEAM.centeringMaxSpeed,
    );
    const up = Math.min(liftSpeed(target.massKg, beamStrength) * share, (hatchY - target.pos.y) / dt);
    target.body.setLinvel({ x: pull.x, y: up, z: pull.z }, true);
    if (target.kind === 'vehicle') target.body.setAngvel({ x: 0, y: BEAM.vehicleSpin, z: 0 }, true);
    else target.body.setAngvel({ x: BEAM.tumbleSpeed * 0.4, y: BEAM.tumbleSpeed, z: BEAM.tumbleSpeed * 0.25 }, true);
  }
  if (!waiting) beam.blocked = false;
  return aboard;
}
