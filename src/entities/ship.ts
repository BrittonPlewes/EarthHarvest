import { BASE_STATS, type ShipStats } from '../config/progression';
import { SHIP } from '../config/ship';
import type { Vec2, Vec3 } from '../core/math';
import { clamp, limitLength } from '../core/math';
import { loadFactors } from '../systems/payload';
import type { Terrain } from '../world/terrain';

export interface Ship {
  pos: Vec3;
  prevPos: Vec3;
  vel: Vec2;
  /** Vertical speed while following the hills. */
  climb: number;
  hull: number;
  readonly stats: ShipStats;
}

/** `ground` is the spot it hovers above. */
export function createShip(ground: Vec3, stats: ShipStats = BASE_STATS): Ship {
  const pos = { ...ground, y: ground.y + SHIP.altitude };
  return { pos, prevPos: { ...pos }, vel: { x: 0, z: 0 }, climb: 0, hull: stats.hull, stats };
}

/** Flies the ship. `move` is a world-space direction of length 0..1; `load` is 0 (empty) to 1 (full). */
export function stepShip(ship: Ship, move: Vec2, load: number, halfSize: number, dt: number, speedLimit = Infinity): void {
  const factors = loadFactors(load);
  const maxSpeed = Math.min(ship.stats.maxSpeed * factors.speed, speedLimit);
  const change = { x: move.x * maxSpeed - ship.vel.x, z: move.z * maxSpeed - ship.vel.z };
  const speed = Math.hypot(ship.vel.x, ship.vel.z);
  const steering = move.x !== 0 || move.z !== 0;

  let delta: Vec2;
  if (!steering || speed < 0.01) {
    delta = limitLength(change, (steering ? SHIP.accel : SHIP.brake) * factors.accel * dt);
  } else {
    // Split into "along travel" and "sideways", because turning has its own limit.
    const dir = { x: ship.vel.x / speed, z: ship.vel.z / speed };
    const along = change.x * dir.x + change.z * dir.z;
    const limit = SHIP.accel * factors.accel * dt;
    const a = clamp(along, -limit, limit);
    const side = limitLength(
      { x: change.x - dir.x * along, z: change.z - dir.z * along },
      SHIP.turnAccel * factors.turn * dt,
    );
    delta = { x: dir.x * a + side.x, z: dir.z * a + side.z };
  }
  ship.vel.x += delta.x;
  ship.vel.z += delta.z;

  ship.prevPos = { ...ship.pos };
  for (const axis of ['x', 'z'] as const) {
    const next = ship.pos[axis] + ship.vel[axis] * dt;
    ship.pos[axis] = clamp(next, -halfSize, halfSize);
    if (next !== ship.pos[axis]) ship.vel[axis] = 0;
  }
}

/** Slides the ship along rock that is too tall to fly over. */
export function avoidRock(ship: Ship, terrain: Terrain): void {
  const bump = terrain.collideFlyer(ship.pos, SHIP.bumpRadius, SHIP.altitude);
  if (!bump) return;
  ship.pos.x = bump.x;
  ship.pos.z = bump.z;
  const into = ship.vel.x * bump.normal.x + ship.vel.z * bump.normal.z;
  if (into < 0) {
    ship.vel.x -= bump.normal.x * into;
    ship.vel.z -= bump.normal.z * into;
  }
}

const SAMPLES: readonly Vec2[] = [
  { x: 0, z: 0 },
  ...Array.from({ length: 8 }, (_, i) => ({ x: Math.sin((i * Math.PI) / 4), z: Math.cos((i * Math.PI) / 4) })),
];

/**
 * Keeps a steady height above the hills. Low mesas pass underneath. The ground is made of
 * flat tiles, so the ship follows an average through a spring, which never changes speed abruptly.
 */
export function followGround(ship: Ship, terrain: Terrain, dt: number): void {
  const x = ship.pos.x + ship.vel.x * SHIP.groundLookAheadSec;
  const z = ship.pos.z + ship.vel.z * SHIP.groundLookAheadSec;
  let ground = 0;
  let wanted = -Infinity;
  for (const s of SAMPLES) {
    const sx = x + s.x * SHIP.groundSampleRadius;
    const sz = z + s.z * SHIP.groundSampleRadius;
    ground += terrain.heightAt(sx, sz) / SAMPLES.length;
    wanted = Math.max(wanted, terrain.surfaceAt(sx, sz, SHIP.altitude) + SHIP.mesaClearance);
  }
  wanted = Math.max(wanted, ground + SHIP.altitude);
  const k = SHIP.altitudeEase;
  ship.climb += (k * k * (wanted - ship.pos.y) - 2 * k * ship.climb) * dt;
  ship.pos.y += ship.climb * dt;
}
