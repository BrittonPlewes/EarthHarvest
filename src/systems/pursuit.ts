import type RAPIER from '@dimforge/rapier3d-compat';
import { HEAT } from '../config/heat';
import type { LevelConfig } from '../config/level';
import { getArchetype } from '../config/npcs';
import { DRIVING, getPursuer, type PursuerDef } from '../config/pursuers';
import type { SimEvent } from '../core/events';
import { clamp, clamp01, dist2d, lerp, type Vec2 } from '../core/math';
import type { Rng } from '../core/rng';
import { DAMAGE } from '../config/damage';
import { initialTransform, type Liftable } from '../entities/liftable';
import type { Bullet, Pursuer } from '../entities/pursuer';
import type { Ship } from '../entities/ship';
import { addVehicleBody, distanceToObstacle } from '../physics/physics';
import type { Terrain } from '../world/terrain';
import { heatAfterCall, nextHeat, wantedCount } from './heat';
import { fireBullet, stepBullets } from './projectiles';
import { gunnersOf, isActive, isForgotten, isOutOfAction, letCrewOut, OFFICER_ID_BASE, spotInWorld, stepFalling } from './vehicles';

const EDGE = 3;
/** Officers hold their guns this far above the middle of their body. */
export const GUN_HEIGHT = 0.7;
/** Cars drop off ledges no faster than this. */
const MAX_DROP_SPEED = 8;
const wrapAngle = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

/** Everything about being hunted: community heat, pursuers and their bullets. */
export interface PursuitState {
  heat: number;
  pursuers: Pursuer[];
  bullets: Bullet[];
  /** Where the ship was last reported or seen. */
  lastKnown: Vec2 | null;
  dispatchSec: number;
  nextId: number;
  /** No new police set off while a militia handles things. */
  policeHeld: boolean;
}

export const createPursuit = (): PursuitState => ({
  heat: 0,
  pursuers: [],
  bullets: [],
  lastKnown: null,
  dispatchSec: 0,
  nextId: 0,
  policeHeld: false,
});

export interface PursuitContext {
  world: RAPIER.World;
  level: LevelConfig;
  terrain: Terrain;
  ship: Ship;
  /** Everything the beam can pick up. Officers on foot are added here. */
  items: Liftable[];
  /** The mothership shields a docked ship. */
  docked: boolean;
  /** How well lit the ship is, 0..1. */
  exposure: number;
  rng: Rng;
  emit: (e: SimEvent) => void;
  dt: number;
}

export function reportCall(state: PursuitState, at: Vec2): void {
  state.heat = heatAfterCall(state.heat);
  state.lastKnown = { x: at.x, z: at.z };
  // Units that are already searching head for the new report.
  for (const p of state.pursuers) if (p.mode === 'searching') p.goal = { ...state.lastKnown };
}

export const isSeen = (state: PursuitState): boolean => state.pursuers.some((p) => p.mode === 'chasing');

/** Advances the hunt by one step. Returns the damage done to the ship. */
export function stepPursuit(state: PursuitState, ctx: PursuitContext): number {
  state.heat = nextHeat(state.heat, isSeen(state), ctx.dt);
  dispatch(state, ctx);
  for (const p of [...state.pursuers]) stepPursuer(state, p, ctx);
  const damage = stepBullets(state.bullets, ctx.ship.pos, ctx.terrain, ctx.dt);
  return ctx.docked ? 0 : damage;
}

function dispatch(state: PursuitState, ctx: PursuitContext): void {
  state.dispatchSec = Math.max(0, state.dispatchSec - ctx.dt);
  ctx.level.response.forEach((tier, index) => {
    const active = state.pursuers.filter((p) => p.tier === index && isActive(p));
    const wanted = wantedCount(tier, state.heat, active.length);
    if (active.length < wanted && state.dispatchSec === 0 && !state.policeHeld) {
      state.dispatchSec = HEAT.dispatchSec;
      spawn(state, ctx, tier.pursuer, index);
    }
    // Nobody breaks off a chase because of a number.
    const idle = active.find((p) => p.mode === 'searching' && p.officers.length === 0);
    if (active.length > wanted && idle) idle.mode = 'leaving';
  });
}

function spawn(state: PursuitState, ctx: PursuitContext, defId: string, tier: number): void {
  const { rng, level, ship } = ctx;
  const def = getPursuer(defId);
  const edge = level.halfSize - EDGE;
  let at: Vec2 = { x: edge, z: edge };
  for (let i = 0; i < 30; i++) {
    const along = rng.range(-edge, edge);
    const side = rng.next() < 0.5 ? -edge : edge;
    at = rng.next() < 0.5 ? { x: along, z: side } : { x: side, z: along };
    if (
      dist2d(at, ship.pos) > DRIVING.spawnDistance &&
      dist2d(at, level.mothership) > level.mothership.dockRadius + DRIVING.mothershipMargin &&
      distanceToObstacle(ctx.world, ctx.terrain, at, Math.atan2(-at.x, -at.z), DRIVING.lookAhead) === null
    ) break;
  }
  const { shirts } = getArchetype(def.crew.archetype).look;
  const aboard = Array.from({ length: def.crew.count }, () => ({
    id: OFFICER_ID_BASE + state.nextId++,
    shirt: rng.int(0, shirts.length - 1),
    reloadSec: def.gun.everySec,
  }));
  const car = createVehicle(state.nextId++, ctx.world, ctx.terrain, at, Math.atan2(-at.x, -at.z), defId);
  state.pursuers.push({ ...car, tier, mode: 'searching', goal: { ...(state.lastKnown ?? { x: 0, z: 0 }) }, aboard });
  ctx.emit({ type: 'pursuer-arrived', name: def.name });
}

/** An empty vehicle, parked on the ground. */
export function createVehicle(id: number, world: RAPIER.World, terrain: Terrain, at: Vec2, yaw: number, defId: string): Pursuer {
  const def = getPursuer(defId);
  const body = addVehicleBody(world, { ...at, y: terrain.heightAt(at.x, at.z) }, yaw, def.half, def.massKg);
  return {
    kind: 'vehicle',
    id,
    name: def.name,
    massKg: def.massKg,
    value: 0,
    ...initialTransform(body),
    health: DAMAGE.vehicleHealth,
    air: 'grounded',
    loose: false,
    restSec: 0,
    fallSec: 0,
    stunSec: 0,
    outSec: 0,
    def: defId,
    tier: null,
    body,
    yaw,
    speed: 0,
    mode: 'parked',
    goal: { x: at.x, z: at.z },
    sighting: 0,
    searchSec: 0,
    aboard: [],
    officers: [],
    crewSec: 0,
    recalling: false,
    stuckSec: 0,
    reverseSec: 0, jams: 0, sinceJamSec: 0,
  };
}

function stepPursuer(state: PursuitState, p: Pursuer, ctx: PursuitContext): void {
  const def = getPursuer(p.def);
  const { ship, dt, rng } = ctx;
  const distance = dist2d(p.pos, ship.pos);

  if (p.air === 'falling') stepFalling(state, p, ctx);
  if (p.loose) {
    // Its officers on foot carry on without it.
    stepCrew(state, p, def, distance, ctx);
    if (p.air === 'grounded' && isOutOfAction(p) && isForgotten(p, ship.pos, dt)) removePursuer(state, p, ctx);
    return;
  }
  if (p.stunSec > 0 || p.mode === 'parked') {
    p.stunSec = Math.max(0, p.stunSec - dt);
    drive(p, def, true, ctx);
    return;
  }
  if (p.mode !== 'leaving') {
    const visible =
      !ctx.docked && ship.hull > 0 && distance < lerp(def.sightDark, def.sightBright, ctx.exposure) && !ctx.terrain.blocks(p.pos, ship.pos);
    p.sighting = clamp01(p.sighting + (visible ? dt / def.spotSec : -dt / def.loseSec));
    if (p.mode === 'searching' && p.sighting >= 1) {
      p.mode = 'chasing';
      ctx.emit({ type: 'spotted', by: def.force });
    } else if (p.mode === 'chasing' && p.sighting <= 0) {
      p.mode = 'searching';
      p.searchSec = 0;
      p.goal = { ...(state.lastKnown ?? p.pos) };
      if (!isSeen(state)) ctx.emit({ type: 'lost-them' });
    }
    if (p.mode === 'chasing' && visible) {
      state.lastKnown = { x: ship.pos.x, z: ship.pos.z };
      // Each car takes its own side, so they surround the ship instead of bunching up.
      // With gunners in the back it keeps going around, always heading for a point further along.
      const circling = def.bed && gunnersOf(p).length > 0;
      const a = circling
        ? Math.atan2(p.pos.x - ship.pos.x, p.pos.z - ship.pos.z) + (p.id % 2 ? -1 : 1) * DRIVING.circleAhead
        : p.id * 2.4;
      const r = circling ? def.bed!.circle : def.standOff;
      p.goal = { x: ship.pos.x + Math.sin(a) * r, z: ship.pos.z + Math.cos(a) * r };
    }
  }

  // Those who weren't sent by anyone decide for themselves when to call it a night.
  if (p.mode === 'searching' && p.tier === null && p.officers.length === 0) {
    p.searchSec += dt;
    if (p.searchSec > DRIVING.giveUpSec) p.mode = 'leaving';
  }

  const edge = ctx.level.halfSize - EDGE;
  if (p.mode === 'searching' && dist2d(p.pos, p.goal) < def.standOff) {
    const around = state.lastKnown ?? p.pos;
    const a = rng.range(0, Math.PI * 2);
    const r = Math.sqrt(rng.next()) * def.searchRadius;
    p.goal = { x: around.x + Math.cos(a) * r, z: around.z + Math.sin(a) * r };
  } else if (p.mode === 'leaving') {
    const alongX = Math.abs(p.pos.x) > Math.abs(p.pos.z);
    p.goal = alongX ? { x: Math.sign(p.pos.x) * (edge + 4), z: p.pos.z } : { x: p.pos.x, z: Math.sign(p.pos.z) * (edge + 4) };
    if (Math.max(Math.abs(p.pos.x), Math.abs(p.pos.z)) >= edge) {
      removePursuer(state, p, ctx);
      return;
    }
  }
  if (p.mode !== 'leaving') {
    p.goal = ctx.terrain.pushOut(keepInBounds(p.goal, edge, ctx.level.mothership), DRIVING.mesaMargin);
  }

  const holding = stepCrew(state, p, def, distance, ctx);
  if (p.mode === 'chasing') shootFromBed(state, p, def, ctx);
  drive(p, def, holding, ctx);
}

/** Gunners in the back of a truck fire whenever the ship is in reach, also while driving. */
function shootFromBed(state: PursuitState, p: Pursuer, def: PursuerDef, ctx: PursuitContext): void {
  const { ship, rng, dt } = ctx;
  if (!def.bed || ship.hull <= 0) return;
  for (const { rider, spot } of gunnersOf(p)) {
    const from = spotInWorld(p, spot);
    if (dist2d(from, ship.pos) >= def.gun.range || ctx.terrain.blocks(from, ship.pos)) continue;
    rider.reloadSec -= dt;
    if (rider.reloadSec > 0) continue;
    rider.reloadSec = def.gun.everySec * rng.range(0.85, 1.15);
    from.y += GUN_HEIGHT;
    const gun = { ...def.gun, spread: def.gun.spread * def.bed.shake };
    state.bullets.push(fireBullet(state.nextId++, from, ship.pos, ship.vel, gun, rng));
    ctx.emit({ type: 'shot-fired' });
  }
}

/** Lets officers out, gives them orders, and gets them back in. Returns true while the car must stay put. */
function stepCrew(state: PursuitState, p: Pursuer, def: PursuerDef, distance: number, ctx: PursuitContext): boolean {
  const { dt, ship } = ctx;
  if (p.officers.length === 0) {
    p.recalling = false;
    if (p.loose) return true;
    if (p.mode !== 'chasing' || distance > def.deployRange || gunnersOf(p).length > 0) {
      p.crewSec = 0;
      return false;
    }
    if (Math.abs(p.speed) < 0.5) p.crewSec += dt;
    if (p.crewSec >= def.deploySec) letCrewOut(p, ctx);
    return true;
  }

  // Those who belong in the back of a truck climb in again as soon as they can, unless only one is left.
  const rides = def.bed !== undefined && p.aboard.length + p.officers.length > 1;
  const recall = !p.loose && (rides || p.mode !== 'chasing' || distance > def.recallRange);
  if (recall !== p.recalling) {
    p.recalling = recall;
    p.crewSec = 0;
  }
  p.crewSec += dt;
  for (const o of [...p.officers]) {
    const { person } = o;
    if (person.npc.mode !== 'walking') continue; // in the beam, falling, or dazed
    if (recall) {
      person.npc.orders = { goal: p.pos, aiming: false };
      const close = dist2d(person.pos, p.pos) < DRIVING.boardRadius;
      if ((close && p.crewSec > DRIVING.boardSec) || p.crewSec > DRIVING.boardTimeoutSec) {
        p.officers.splice(p.officers.indexOf(o), 1);
        ctx.items.splice(ctx.items.indexOf(person), 1);
        ctx.world.removeRigidBody(person.body);
        // Not everyone in the back is ready at the same moment.
        p.aboard.push({ id: person.id, shirt: person.shirt, reloadSec: def.gun.everySec * (0.3 + p.aboard.length * 0.3) });
      }
      continue;
    }
    // Run into range, then stand still to aim and shoot.
    const inRange =
      ship.hull > 0 &&
      dist2d(person.pos, ship.pos) < def.gun.range &&
      !ctx.terrain.blocks(person.pos, ship.pos);
    // Without a car they only follow a ship that stays close.
    const follow = !inRange && dist2d(person.pos, ship.pos) < def.recallRange;
    person.npc.orders = { goal: follow ? { x: ship.pos.x, z: ship.pos.z } : null, aiming: inRange };
    if (!inRange) continue;
    o.reloadSec -= dt;
    if (o.reloadSec > 0) continue;
    o.reloadSec = def.gun.everySec * ctx.rng.range(0.85, 1.15);
    const muzzle = { x: person.pos.x, y: person.pos.y + GUN_HEIGHT, z: person.pos.z };
    state.bullets.push(fireBullet(state.nextId++, muzzle, ship.pos, ship.vel, def.gun, ctx.rng));
    ctx.emit({ type: 'shot-fired' });
  }
  return true;
}

function removePursuer(state: PursuitState, p: Pursuer, ctx: PursuitContext): void {
  for (const { person } of p.officers) {
    ctx.items.splice(ctx.items.indexOf(person), 1);
    ctx.world.removeRigidBody(person.body);
  }
  ctx.world.removeRigidBody(p.body);
  state.pursuers.splice(state.pursuers.indexOf(p), 1);
}

/** Keeps goals on the map and out from under the mothership. */
function keepInBounds(goal: Vec2, edge: number, dock: LevelConfig['mothership']): Vec2 {
  const keepOut = dock.dockRadius + DRIVING.mothershipMargin;
  const d = dist2d(goal, dock);
  let { x, z } = goal;
  if (d < keepOut) {
    // Toward the middle of the map if the goal is dead center.
    const dir = d > 0.1 ? { x: (x - dock.x) / d, z: (z - dock.z) / d } : { x: -Math.sign(dock.x), z: 0 };
    x = dock.x + dir.x * keepOut;
    z = dock.z + dir.z * keepOut;
  }
  return { x: clamp(x, -edge, edge), z: clamp(z, -edge, edge) };
}

function drive(p: Pursuer, def: PursuerDef, holding: boolean, ctx: PursuitContext): void {
  const { dt, world, terrain } = ctx;
  const next = terrain.routeTo(p.pos, p.goal, DRIVING.mesaMargin);
  if (holding) p.reverseSec = p.stuckSec = 0;
  p.sinceJamSec += dt;
  const distance = dist2d(p.pos, p.goal);
  const heading = wrapAngle(Math.atan2(next.x - p.pos.x, next.z - p.pos.z) - p.yaw);
  const arrived = def.bed && gunnersOf(p).length > 0 && dist2d(p.pos, ctx.ship.pos) < def.bed.circle * 1.5;
  const top = p.mode === 'chasing' && !arrived ? def.speed : def.searchSpeed;
  const parked = holding || (p.mode === 'chasing' && distance < DRIVING.parkDistance);
  let wanted = parked ? 0 : top * (Math.abs(heading) > 1.2 ? 0.5 : 1);
  let steer = clamp(heading * 2, -1, 1);

  if (p.reverseSec > 0) {
    p.reverseSec -= dt;
    wanted = -top * 0.5;
    steer = (p.id + p.jams) % 2 ? 1 : -1;
  } else if (!parked) {
    // Two feelers ahead: turn away from whichever finds something closer.
    const left = distanceToObstacle(world, terrain, p.pos, p.yaw + DRIVING.whiskerAngle, DRIVING.lookAhead);
    const right = distanceToObstacle(world, terrain, p.pos, p.yaw - DRIVING.whiskerAngle, DRIVING.lookAhead);
    if (left !== null || right !== null) {
      steer = (left ?? Infinity) < (right ?? Infinity) ? -1 : 1;
      wanted *= 0.65;
    }
    const v = p.body.linvel();
    p.stuckSec = Math.hypot(v.x, v.z) < 1 ? p.stuckSec + dt : 0;
    if (p.stuckSec > DRIVING.stuckSec) {
      p.stuckSec = 0;
      p.jams = p.sinceJamSec < DRIVING.jamSec ? p.jams + 1 : 1;
      p.sinceJamSec = 0;
      p.reverseSec = DRIVING.reverseSec * Math.min(p.jams, DRIVING.maxJams);
      // Whatever it is looking for, it can't get there this way. Arriving makes it pick another spot.
      if (p.mode === 'searching' && p.jams >= DRIVING.maxJams) p.goal = { x: p.pos.x, z: p.pos.z };
    }
  }

  p.speed += clamp(wanted - p.speed, -def.accel * dt, def.accel * dt);
  // Cars can't turn on the spot.
  const turn = parked ? 0 : steer * def.turnRate * clamp(p.speed / (def.searchSpeed * 0.6), -1, 1);
  const rise = terrain.heightAt(p.pos.x, p.pos.z) + def.half.height - p.pos.y;
  p.body.setLinvel({ x: Math.sin(p.yaw) * p.speed, y: Math.max((rise / dt) * 0.4, -MAX_DROP_SPEED), z: Math.cos(p.yaw) * p.speed }, true);
  p.body.setAngvel({ x: 0, y: turn, z: 0 }, true);
}

/** Copies physics results back, after the world has stepped. */
export function syncPursuers(state: PursuitState): void {
  for (const p of state.pursuers) {
    p.prevPos = p.pos;
    p.prevRot = p.rot;
    p.pos = p.body.translation();
    p.rot = p.body.rotation();
    // Where its nose points, also when it lies on its side.
    const { x, y, z, w } = p.rot;
    p.yaw = Math.atan2(2 * (x * z + w * y), 1 - 2 * (x * x + y * y));
  }
}
