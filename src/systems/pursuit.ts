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
import type { Bullet, Pursuer, Rider } from '../entities/pursuer';
import type { Ship } from '../entities/ship';
import { addVehicleBody, distanceToObstacle } from '../physics/physics';
import type { Terrain } from '../world/terrain';
import { onStreet, routeAlongStreets, streetEnds, type Streets } from '../world/streets';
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
  /** Where it was going at that moment, in meters per second. */
  lastHeading: Vec2;
  dispatchSec: number;
  /** For each tier that comes from far away: how long until it gets here, once called in. */
  travel: Map<number, number>;
  nextId: number;
  /** No new police set off while a militia handles things. */
  policeHeld: boolean;
}

export const createPursuit = (): PursuitState => ({
  heat: 0,
  pursuers: [],
  bullets: [],
  lastKnown: null,
  lastHeading: { x: 0, z: 0 },
  dispatchSec: 0,
  travel: new Map(),
  nextId: 0,
  policeHeld: false,
});

export interface PursuitContext {
  world: RAPIER.World;
  level: LevelConfig;
  terrain: Terrain;
  /** In a city, cars keep to these. */
  streets: Streets | null;
  ship: Ship;
  /** Everything the beam can pick up. Officers on foot are added here. */
  items: Liftable[];
  /** The mothership shields a docked ship. */
  docked: boolean;
  /** How well lit the ship is, 0..1. */
  exposure: number;
  /** Looks like something else, so nobody goes after it. */
  disguised: boolean;
  rng: Rng;
  emit: (e: SimEvent) => void;
  dt: number;
}

export function reportCall(state: PursuitState, at: Vec2): void {
  state.heat = heatAfterCall(state.heat);
  state.lastKnown = { x: at.x, z: at.z };
  state.lastHeading = { x: 0, z: 0 };
  // Units that are already searching head for the new report.
  for (const p of state.pursuers) {
    if (p.mode !== 'searching') continue;
    p.goal = { ...state.lastKnown };
    if (getPursuer(p.def).team) p.searchSec = 0;
  }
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
    if (wanted > 0 && !hasArrived(state, index, tier.pursuer, ctx)) return;
    if (wanted === 0) state.travel.delete(index);
    if (active.length < wanted && state.dispatchSec === 0 && !state.policeHeld) {
      const sent = getPursuer(tier.pursuer).local ? muster(state, ctx, tier.pursuer, index) : spawn(state, ctx, tier.pursuer, index);
      if (sent) state.dispatchSec = HEAT.dispatchSec;
    }
    // Nobody breaks off a chase because of a number.
    const idle = active.find((p) => p.mode === 'searching' && p.officers.length === 0);
    if (active.length > wanted && idle) idle.mode = 'leaving';
  });
}

/** Counts down the journey of those who come from far away. It starts when they are first wanted. */
function hasArrived(state: PursuitState, tier: number, defId: string, ctx: PursuitContext): boolean {
  const { travelSec } = getPursuer(defId);
  if (travelSec === undefined) return true;
  const left = state.travel.get(tier);
  if (left === undefined) {
    if (state.travel.size === 0) ctx.emit({ type: 'fbi-called' });
    state.travel.set(tier, travelSec);
    return false;
  }
  state.travel.set(tier, Math.max(0, left - ctx.dt));
  return left <= 0;
}

/** In how many of eight directions the view is clear. Hardly any in a paddock. */
const waysOut = ({ world, terrain }: PursuitContext, at: Vec2): number =>
  Array.from({ length: 8 }, (_, i) => distanceToObstacle(world, terrain, at, (i * Math.PI) / 4, DRIVING.wayOutLength)).filter((d) => d === null).length;

function spawn(state: PursuitState, ctx: PursuitContext, defId: string, tier: number): boolean {
  const { rng, level, ship, streets } = ctx;
  const def = getPursuer(defId);
  const edge = level.halfSize - EDGE;
  let at: Vec2 = { x: edge, z: edge };
  const far = (p: Vec2): boolean => dist2d(p, ship.pos) > DRIVING.spawnDistance && dist2d(p, level.mothership) > level.mothership.dockRadius + DRIVING.mothershipMargin;
  if (streets) {
    const ends = streetEnds(streets, edge);
    const free = ends.filter(far);
    const choice = free.length > 0 ? free : ends;
    at = choice[rng.int(0, choice.length - 1)]!;
  }
  for (let i = 0; i < 30 && !streets; i++) {
    const along = rng.range(-edge, edge);
    const side = rng.next() < 0.5 ? -edge : edge;
    at = rng.next() < 0.5 ? { x: along, z: side } : { x: side, z: along };
    if (
      far(at) &&
      dist2d(at, ctx.terrain.pushOut(at, DRIVING.spawnRoom)) < 0.01 && // some mesas stand right at the edge
      distanceToObstacle(ctx.world, ctx.terrain, at, Math.atan2(-at.x, -at.z), DRIVING.lookAhead) === null &&
      waysOut(ctx, at) >= DRIVING.minWaysOut
    ) break;
  }
  const aboard = createCrew(state, def, rng);
  // Straight down the street, or else toward the middle.
  const yaw = !streets ? Math.atan2(-at.x, -at.z) : Math.abs(at.x) === edge ? Math.atan2(-at.x, 0) : Math.atan2(0, -at.z);
  const car = createVehicle(state.nextId++, ctx.world, ctx.terrain, at, yaw, defId);
  state.pursuers.push({ ...car, tier, mode: 'searching', goal: { ...(state.lastKnown ?? { x: 0, z: 0 }) }, aboard });
  ctx.emit({ type: 'pursuer-arrived', name: def.name, force: def.force });
  return true;
}

const createCrew = (state: PursuitState, { crew, gun }: PursuerDef, rng: Rng): Rider[] =>
  Array.from({ length: crew.count }, (_, i) => ({
    id: OFFICER_ID_BASE + state.nextId++,
    shirt: rng.int(0, getArchetype(crew.archetype).look.shirts.length - 1),
    // Those in an open bed don't all fire at once.
    reloadSec: gun.everySec * (1 - i * 0.25),
  }));

/** Locals climb into a truck that is parked out of sight. Returns false if there is none left. */
function muster(state: PursuitState, ctx: PursuitContext, defId: string, tier: number): boolean {
  const def = getPursuer(defId);
  const goal = state.lastKnown ?? ctx.ship.pos;
  const ride = state.pursuers
    .filter((p) => p.def === defId && p.mode === 'parked' && p.air === 'grounded' && !p.loose && dist2d(p.pos, ctx.ship.pos) > DRIVING.musterDistance)
    .sort((a, b) => dist2d(a.pos, goal) - dist2d(b.pos, goal))[0];
  if (!ride) return false;
  const first = !state.pursuers.some((p) => isActive(p) && getPursuer(p.def).force === def.force);
  Object.assign(ride, { tier, mode: 'searching', goal: { x: goal.x, z: goal.z }, searchSec: 0, aboard: createCrew(state, def, ctx.rng) });
  ctx.emit(first ? { type: 'militia-formed' } : { type: 'pursuer-arrived', name: def.name, force: def.force });
  return true;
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
    blindSec: 0,
    outSec: 0,
    def: defId,
    tier: null,
    body,
    yaw,
    speed: 0,
    mode: 'parked',
    goal: { x: at.x, z: at.z },
    sighting: 0,
    sees: false,
    searchSec: 0,
    aboard: [],
    officers: [],
    crewSec: 0,
    recalling: false,
    stuckSec: 0, stuckAt: { x: 0, z: 0 },
    reverseSec: 0, jams: 0, sinceJamSec: 0,
  };
}

function stepPursuer(state: PursuitState, p: Pursuer, ctx: PursuitContext): void {
  const def = getPursuer(p.def);
  const { ship, dt, rng } = ctx;
  const distance = dist2d(p.pos, ship.pos);
  p.sees = false;
  p.blindSec = Math.max(0, p.blindSec - dt);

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
      p.blindSec === 0 && !ctx.docked && !ctx.disguised && ship.hull > 0 && distance < lerp(def.sightDark, def.sightBright, ctx.exposure) && !ctx.terrain.blocks(p.pos, ship.pos);
    p.sees = visible;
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
      state.lastHeading = { ...ship.vel };
      // Each car takes its own side, so they surround the ship instead of bunching up.
      // With gunners in the back it keeps going around, always heading for a point further along.
      const circling = def.bed && gunnersOf(p).length > 0;
      const a = circling
        ? Math.atan2(p.pos.x - ship.pos.x, p.pos.z - ship.pos.z) + (p.id % 2 && !def.local ? -1 : 1) * DRIVING.circleAhead // locals all go the same way around, or they'd meet head-on
        : p.id * 2.4;
      const r = circling ? def.bed!.circle : def.standOff;
      p.goal = { x: ship.pos.x + Math.sin(a) * r, z: ship.pos.z + Math.cos(a) * r };
      if (def.team) p.goal = ahead(p.goal, ship.vel, def.team.leadSec);
    }
  }

  // Those who weren't sent by anyone decide for themselves when to call it a night.
  if (p.mode === 'searching' && p.officers.length === 0) {
    p.searchSec += dt;
    if (p.tier === null && p.searchSec > DRIVING.giveUpSec) p.mode = 'leaving';
  }

  const edge = ctx.level.halfSize - EDGE;
  const alerted = def.team !== undefined && p.mode === 'searching' && isSeen(state);
  if (def.team && p.mode === 'searching') {
    const around = state.lastKnown ?? p.pos;
    // Over the radio they hear where the ship is, so they come from all sides.
    if (alerted) p.searchSec = 0;
    const { angle, radius } = sweepOf(state, p, def.team, def);
    const middle = alerted ? ahead(around, state.lastHeading, def.team.leadSec) : ahead(around, state.lastHeading, SWEEP_AHEAD_SEC);
    p.goal = { x: middle.x + Math.sin(angle) * radius, z: middle.z + Math.cos(angle) * radius };
  } else if (p.mode === 'searching' && dist2d(p.pos, p.goal) < def.standOff) {
    const around = state.lastKnown ?? p.pos;
    const a = rng.range(0, Math.PI * 2);
    const r = Math.sqrt(rng.next()) * def.searchRadius;
    p.goal = { x: around.x + Math.cos(a) * r, z: around.z + Math.sin(a) * r };
  } else if (p.mode === 'leaving') {
    const alongX = Math.abs(p.pos.x) > Math.abs(p.pos.z);
    const ends = ctx.streets && streetEnds(ctx.streets, edge + 4);
    p.goal = ends ? ends.reduce((a, b) => (dist2d(b, p.pos) < dist2d(a, p.pos) ? b : a)) : alongX ? { x: Math.sign(p.pos.x) * (edge + 4), z: p.pos.z } : { x: p.pos.x, z: Math.sign(p.pos.z) * (edge + 4) };
    if (Math.max(Math.abs(p.pos.x), Math.abs(p.pos.z)) >= edge) {
      removePursuer(state, p, ctx);
      return;
    }
  }
  if (p.mode !== 'leaving') {
    const goal = keepInBounds(p.goal, edge, ctx.level.mothership);
    p.goal = ctx.streets ? onStreet(ctx.streets, goal) : ctx.terrain.pushOut(goal, DRIVING.mesaMargin);
  }

  const holding = stepCrew(state, p, def, distance, ctx);
  if (p.mode === 'chasing' && p.blindSec === 0) shootFromBed(state, p, def, ctx);
  drive(p, def, holding || p.blindSec > 0, ctx, alerted);
}

/** A search starts where the ship must have gone, had it kept going for this long. */
const SWEEP_AHEAD_SEC = 2;
const ahead = (from: Vec2, vel: Vec2, sec: number): Vec2 => ({ x: from.x + vel.x * sec, z: from.z + vel.z * sec });

/** The part of the circle that a member of a team searches: evenly spread, going around while the circle grows. */
function sweepOf(state: PursuitState, p: Pursuer, team: NonNullable<PursuerDef['team']>, def: PursuerDef): { angle: number; radius: number } {
  const members = state.pursuers.filter((o) => o.def === p.def && isActive(o));
  const place = Math.max(0, members.indexOf(p)) / Math.max(1, members.length);
  // Back to the middle once the circle has reached its full size.
  const grown = (p.searchSec * team.sweepPerSec) % (def.searchRadius - team.sweepStart);
  return { angle: place * Math.PI * 2 + p.searchSec * DRIVING.sweepTurn, radius: team.sweepStart + grown };
}

/** Gunners in the back of a truck fire whenever the ship is in reach, also while driving. */
function shootFromBed(state: PursuitState, p: Pursuer, def: PursuerDef, ctx: PursuitContext): void {
  const { ship, rng, dt } = ctx;
  if (!def.bed || ship.hull <= 0 || ctx.disguised) return;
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
  const { dt, ship, streets } = ctx;
  const deployRange = def.deployRange * (streets ? DRIVING.city.deploy : 1);
  const recallRange = def.recallRange * (streets ? DRIVING.city.recall : 1);
  if (p.officers.length === 0) {
    p.recalling = false;
    if (p.loose) return true;
    if (p.mode !== 'chasing' || distance > deployRange || gunnersOf(p).length > 0) {
      p.crewSec = 0;
      return false;
    }
    if (Math.abs(p.speed) < 0.5) p.crewSec += dt;
    if (p.crewSec >= def.deploySec) letCrewOut(p, ctx);
    return true;
  }

  // Those who belong in the back of a truck climb in again as soon as they can, unless only one is left.
  const rides = def.bed !== undefined && p.aboard.length + p.officers.length > 1;
  const recall = !p.loose && (rides || p.mode !== 'chasing' || distance > recallRange);
  if (recall !== p.recalling) {
    p.recalling = recall;
    p.crewSec = 0;
  }
  p.crewSec += dt;
  for (const o of [...p.officers]) {
    const { person } = o;
    if (person.npc.mode !== 'walking' || person.npc.sickSec > 0) continue; // in the beam, falling, dazed, or gagging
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
      !ctx.disguised &&
      dist2d(person.pos, ship.pos) < def.gun.range &&
      !ctx.terrain.blocks(person.pos, ship.pos);
    // Without a car they only follow a ship that stays close.
    const follow = !inRange && !ctx.disguised && dist2d(person.pos, ship.pos) < recallRange;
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

function drive(p: Pursuer, def: PursuerDef, holding: boolean, ctx: PursuitContext, rush = false): void {
  const { dt, world, terrain, streets } = ctx;
  const next = streets ? routeAlongStreets(streets, p.pos, p.yaw, p.goal) : terrain.routeTo(p.pos, p.goal, DRIVING.mesaMargin);
  const lookAhead = streets ? DRIVING.city.lookAhead : DRIVING.lookAhead;
  if (holding) p.reverseSec = p.stuckSec = 0;
  p.sinceJamSec += dt;
  const distance = dist2d(p.pos, p.goal);
  const heading = wrapAngle(Math.atan2(next.x - p.pos.x, next.z - p.pos.z) - p.yaw);
  const arrived = def.bed && gunnersOf(p).length > 0 && dist2d(p.pos, ctx.ship.pos) < def.bed.circle * 1.5;
  const top = rush || (p.mode === 'chasing' && !arrived) ? def.speed : def.searchSpeed;
  const parked = holding || (p.mode === 'chasing' && distance < DRIVING.parkDistance);
  let wanted = parked ? 0 : top * (Math.abs(heading) > 1.2 ? 0.5 : 1);
  let steer = clamp(heading * 2, -1, 1);

  if (p.reverseSec > 0) {
    p.reverseSec -= dt;
    wanted = -top * 0.5;
    steer = (p.id + p.jams) % 2 ? 1 : -1;
  } else if (!parked) {
    // On each side one feeler slanting outward and one straight ahead from the edge of the car. It turns away from whichever side finds something closer.
    const feel = (side: 1 | -1): number => {
      const edge = { x: p.pos.x + Math.cos(p.yaw) * def.half.width * side, z: p.pos.z - Math.sin(p.yaw) * def.half.width * side };
      const slanted = distanceToObstacle(world, terrain, p.pos, p.yaw + DRIVING.whiskerAngle * side, lookAhead);
      return Math.min(slanted ?? Infinity, distanceToObstacle(world, terrain, edge, p.yaw, lookAhead) ?? Infinity);
    };
    const [left, right] = [feel(1), feel(-1)];
    if (Math.min(left, right) < Infinity) {
      // Right in front: the goal decides which way around.
      const even = Math.abs(left - right) < DRIVING.evenGap;
      steer = (even ? heading < 0 : left < right) ? -1 : 1;
      wanted *= 0.65;
    }
    // By distance, because a car that pushes against something keeps twitching.
    p.stuckSec += dt;
    if (dist2d(p.pos, p.stuckAt) > DRIVING.stuckRadius) {
      p.stuckSec = 0;
      p.stuckAt = { x: p.pos.x, z: p.pos.z };
    }
    if (p.stuckSec > DRIVING.stuckSec) {
      p.stuckSec = 0;
      p.jams = p.sinceJamSec < DRIVING.jamSec ? p.jams + 1 : 1;
      p.sinceJamSec = 0;
      p.reverseSec = DRIVING.reverseSec * Math.min(p.jams, DRIVING.maxJams);
      // Whatever it is looking for, it can't get there this way. Arriving makes it pick another spot.
      if (p.mode === 'searching' && p.jams >= DRIVING.maxJams) p.goal = { x: p.pos.x, z: p.pos.z };
    }
  } else {
    p.stuckSec = 0;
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
