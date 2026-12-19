import { DAMAGE } from '../config/damage';
import { HEAT } from '../config/heat';
import { getArchetype } from '../config/npcs';
import { DRIVING, getPursuer } from '../config/pursuers';
import { dist2d, rotateYaw, yawQuat, type Vec3 } from '../core/math';
import type { PersonEntity } from '../entities/liftable';
import { createPerson } from '../entities/person';
import type { Pursuer, Rider } from '../entities/pursuer';
import { setVehicleLoose } from '../physics/physics';
import { knockDown } from './npc/npcSystem';
import type { PursuitContext, PursuitState } from './pursuit';

/** Keeps officers' ids apart from everyone who was there from the start. */
export const OFFICER_ID_BASE = 1000;
const DOOR_OFFSET = 2;
/** How fast officers are thrown out of a wreck, sideways and up. */
const THROWN = { out: 3, up: 4 };

/** Still a threat, as opposed to parked, leaving, stuck, wrecked or without a crew. */
export const isActive = (p: Pursuer): boolean => p.mode === 'searching' || p.mode === 'chasing';
export const isOutOfAction = (p: Pursuer): boolean =>
  p.mode === 'abandoned' || p.mode === 'stranded' || p.mode === 'wrecked';

/** Those standing in the back of a truck, each with their spot. The first one aboard drives. */
export function gunnersOf(p: Pursuer): { rider: Rider; spot: Vec3 }[] {
  const spots = getPursuer(p.def).bed?.spots ?? [];
  return p.aboard.slice(1, 1 + spots.length).map((rider, i) => ({ rider, spot: spots[i]! }));
}

/** Where a spot in or on a vehicle is in the world, leaving out any tilt. */
export function spotInWorld(p: Pursuer, spot: Vec3): Vec3 {
  const o = rotateYaw(spot, p.yaw);
  return { x: p.pos.x + o.x, y: p.pos.y + spot.y, z: p.pos.z + o.z };
}

/** Puts the crew on foot, one on each side of the car. `staying` of them keep their seats. */
export function letCrewOut(p: Pursuer, ctx: PursuitContext, thrown = false, staying = 0): void {
  const { crew, gun } = getPursuer(p.def);
  p.aboard.splice(staying).forEach((rider, i) => {
    const side = i % 2 ? -1 : 1;
    const out = { x: Math.cos(p.yaw) * side, z: -Math.sin(p.yaw) * side };
    let spot = { x: p.pos.x + out.x * DOOR_OFFSET, z: p.pos.z + out.z * DOOR_OFFSET };
    if (ctx.terrain.isSolid({ ...spot, y: p.pos.y + 1 })) spot = ctx.terrain.pushOut(spot, 1);
    const ground = ctx.terrain.heightAt(spot.x, spot.z);
    const at = { ...spot, y: thrown ? Math.max(ground, p.pos.y) : ground };
    const person = createPerson(ctx.world, rider.id, crew.archetype, at, ctx.rng);
    person.shirt = rider.shirt;
    person.npc.orders = { goal: null, aiming: false };
    if (thrown) knockDown(person, { x: out.x * THROWN.out, y: THROWN.up, z: out.z * THROWN.out });
    ctx.items.push(person);
    // Staggered, so they don't fire as one.
    p.officers.push({ person, reloadSec: gun.everySec * (0.5 + i * 0.4) });
  });
  p.crewSec = 0;
}

/** Turns someone already in the level into an armed member of a vehicle's crew, on foot for now. */
export function enlist(p: Pursuer, person: PersonEntity): void {
  const { crew, gun } = getPursuer(p.def);
  const role = getArchetype(crew.archetype);
  person.name = role.name;
  person.value = role.value;
  Object.assign(person.npc, { archetype: crew.archetype, awareness: 0, level: 'relaxed', orders: { goal: null, aiming: false } });
  p.officers.push({ person, reloadSec: gun.everySec * (0.5 + p.officers.length * 0.4) });
}

function takeOut(state: PursuitState, p: Pursuer, mode: 'abandoned' | 'stranded' | 'wrecked'): void {
  if (p.tier !== null && !isOutOfAction(p)) state.dispatchSec = Math.max(state.dispatchSec, HEAT.replaceSec);
  p.mode = mode;
  p.outSec = 0;
  p.speed = 0;
  p.loose = true;
  if (p.air === 'grounded') setVehicleLoose(p.body, true);
}

/** Call when somebody is taken aboard the ship. A car with no officers left is out of action. */
export function loseOfficer(state: PursuitState, person: PersonEntity): void {
  for (const p of state.pursuers) {
    const i = p.officers.findIndex((o) => o.person === person);
    if (i < 0) continue;
    p.officers.splice(i, 1);
    if (p.officers.length === 0 && p.aboard.length === 0 && !isOutOfAction(p)) takeOut(state, p, 'abandoned');
  }
}

export function onVehicleLifted(p: Pursuer): void {
  p.air = 'lifted';
  p.loose = true;
  p.speed = 0;
  setVehicleLoose(p.body, true);
  p.body.setEnabledRotations(false, true, false, true); // hangs level
}

export function onVehicleReleased(p: Pursuer): void {
  p.air = 'falling';
  p.restSec = p.fallSec = 0;
  p.body.setEnabledRotations(true, true, true, true);
}

export function damageVehicle(state: PursuitState, p: Pursuer, amount: number, ctx: PursuitContext): void {
  if (p.mode === 'wrecked' || amount <= 0) return;
  p.health = Math.max(0, p.health - amount);
  p.stunSec = DAMAGE.stunSec;
  const { name } = p;
  if (p.health > 0) {
    if (amount >= DAMAGE.throwDamage && gunnersOf(p).length > 0) letCrewOut(p, ctx, true, 1);
    ctx.emit({ type: 'vehicle-damaged', name });
    return;
  }
  takeOut(state, p, 'wrecked');
  letCrewOut(p, ctx, true);
  ctx.emit({ type: 'vehicle-wrecked', name });
}

/** Waits for a dropped vehicle to come to rest, then decides what becomes of it. */
export function stepFalling(state: PursuitState, p: Pursuer, ctx: PursuitContext): void {
  const v = p.body.linvel();
  p.fallSec += ctx.dt;
  p.restSec = Math.hypot(v.x, v.y, v.z) < DAMAGE.restSpeed ? p.restSec + ctx.dt : 0;
  if (p.restSec < DAMAGE.restSec && p.fallSec < DAMAGE.maxFallSec) return;
  p.air = 'grounded';
  if (p.mode === 'wrecked' || p.mode === 'abandoned') return;
  if (ctx.terrain.isOnMesa(p.pos)) {
    if (p.mode !== 'stranded') ctx.emit({ type: 'vehicle-stranded', name: p.name });
    takeOut(state, p, 'stranded');
    return;
  }
  // Back on its wheels, and back to work.
  if (p.mode === 'stranded') p.mode = p.aboard.length + p.officers.length > 0 ? 'searching' : 'parked';
  p.loose = false;
  p.stunSec = DAMAGE.stunSec;
  setVehicleLoose(p.body, false);
  p.body.setRotation(yawQuat(p.yaw), true);
  p.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
}

/** Returns true once it can be cleared away: long out of action, and nobody is around to notice. */
export function isForgotten(p: Pursuer, ship: Vec3, dt: number): boolean {
  p.outSec += dt;
  if (p.mode === 'stranded' || p.outSec < DRIVING.towSec) return false;
  return [p, ...p.officers.map((o) => o.person)].every((e) => dist2d(e.pos, ship) > DRIVING.towDistance);
}
