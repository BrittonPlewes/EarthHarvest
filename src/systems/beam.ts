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
  target: Liftable | null;
  phase: 'idle' | 'lifting';
  /** 1 = rock solid, 0 = dropped. */
  stability: number;
  /** True while a target hangs at the hatch because the hold has no room. */
  blocked: boolean;
  /** After a drop, the beam stays off until the trigger is let go, so it can't catch the same target midair. */
  needsRelease: boolean;
}

export const createBeam = (): BeamState => ({
  on: false,
  target: null,
  phase: 'idle',
  stability: 1,
  blocked: false,
  needsRelease: false,
});

function reset(beam: BeamState): void {
  beam.target = null;
  beam.phase = 'idle';
  beam.stability = 1;
  beam.blocked = false;
}

/** Lets go of whatever the beam holds. Anything in the air falls. */
export function releaseBeam(beam: BeamState): void {
  const t = beam.target;
  if (t && beam.phase === 'lifting') {
    t.body.setGravityScale(1, true);
    if (t.kind === 'person') onNpcReleased(t);
    if (t.kind === 'vehicle') onVehicleReleased(t);
  }
  reset(beam);
}

/** How far the beam reaches to each side. */
export const beamRadius = (ship: Ship): number => BEAM.radius * ship.stats.beamWidth;

function nearest(ship: Ship, items: readonly Liftable[]): Liftable | null {
  let best: Liftable | null = null;
  let bestDist = beamRadius(ship);
  for (const item of items) {
    if (!isReachable(item)) continue;
    const d = dist2d(item.pos, ship.pos);
    if (d <= bestDist) {
      best = item;
      bestDist = d;
    }
  }
  return best;
}

/**
 * Advances the beam by one step. Returns a target that reached the hatch and
 * fits aboard, which the caller then moves into the hold.
 */
export function stepBeam(
  beam: BeamState,
  trigger: boolean,
  ship: Ship,
  items: readonly Liftable[],
  fits: (item: Liftable) => boolean,
  emit: (e: SimEvent) => void,
  dt: number,
): Liftable | null {
  if (!trigger) beam.needsRelease = false;
  beam.on = trigger && !beam.needsRelease;
  if (!beam.on) {
    releaseBeam(beam);
    return null;
  }

  if (!beam.target) {
    const found = nearest(ship, items);
    if (!found) return null;
    beam.target = found;
    beam.phase = 'lifting';
    if (found.kind === 'person') onNpcLifted(found);
    if (found.kind === 'vehicle') onVehicleLifted(found);
    found.body.setGravityScale(0, true);
    emit({ type: 'lift-started', name: found.name });
  }

  const target = beam.target;
  const hauling = target.kind === 'vehicle' && beam.blocked;

  const { beamStrength, beamSteadiness } = ship.stats;
  const speed = Math.hypot(ship.vel.x, ship.vel.z);
  const safeSpeed = hauling ? BEAM.haulSafeSpeed : BEAM.safeSpeed;
  beam.stability = nextStability(beam.stability, speed, dt, safeSpeed, beamSteadiness);
  const slipped = dist2d(target.pos, ship.pos) > beamRadius(ship) * BEAM.slipRadiusFactor;
  if (beam.stability <= 0 || slipped) {
    emit({ type: 'dropped', name: target.name });
    releaseBeam(beam);
    beam.on = false;
    beam.needsRelease = true;
    return null;
  }

  const hatchY = ship.pos.y - (target.kind === 'vehicle' ? BEAM.vehicleDrop : BEAM.hatchDrop);
  const atHatch = target.pos.y >= hatchY - 0.1;
  if (atHatch && fits(target)) {
    reset(beam);
    return target;
  }
  if (atHatch && !beam.blocked) {
    beam.blocked = true;
    emit(target.kind === 'vehicle' ? { type: 'too-heavy', name: target.name } : { type: 'hold-full' });
  }

  const pull = limitLength(
    {
      x: (ship.pos.x - target.pos.x) * BEAM.centeringGain,
      z: (ship.pos.z - target.pos.z) * BEAM.centeringGain,
    },
    BEAM.centeringMaxSpeed,
  );
  const up = Math.min(liftSpeed(target.massKg, beamStrength), (hatchY - target.pos.y) / dt);
  target.body.setLinvel({ x: pull.x, y: up, z: pull.z }, true);
  if (target.kind === 'vehicle') {
    target.body.setAngvel({ x: 0, y: BEAM.vehicleSpin, z: 0 }, true);
    return null;
  }
  target.body.setAngvel({ x: BEAM.tumbleSpeed * 0.4, y: BEAM.tumbleSpeed, z: BEAM.tumbleSpeed * 0.25 }, true);
  return null;
}
