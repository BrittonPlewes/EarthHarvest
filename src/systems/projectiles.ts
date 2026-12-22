import { SHIP } from '../config/ship';
import type { GunDef } from '../config/pursuers';
import type { Vec2, Vec3 } from '../core/math';
import type { Rng } from '../core/rng';
import type { Bullet } from '../entities/pursuer';
import type { Terrain } from '../world/terrain';

const LIFE_SEC = 2;

/** Aims at the ship, leading it only partly, so a fast-moving ship is hard to hit. */
export function fireBullet(id: number, from: Vec3, ship: Vec3, shipVel: Vec2, gun: GunDef, rng: Rng): Bullet {
  const flight = Math.hypot(ship.x - from.x, ship.y - from.y, ship.z - from.z) / gun.bulletSpeed;
  const dir = {
    x: ship.x + shipVel.x * flight * gun.lead + rng.range(-gun.spread, gun.spread) - from.x,
    y: ship.y + rng.range(-gun.spread, gun.spread) * 0.5 - from.y,
    z: ship.z + shipVel.z * flight * gun.lead + rng.range(-gun.spread, gun.spread) - from.z,
  };
  const k = gun.bulletSpeed / Math.hypot(dir.x, dir.y, dir.z);
  const vel = { x: dir.x * k, y: dir.y * k, z: dir.z * k };
  return { id, pos: { ...from }, prevPos: { ...from }, vel, damage: gun.damage, lifeSec: LIFE_SEC, ray: gun.ray === true };
}

/** Moves bullets, removes spent ones, and returns the total damage done to the ship. */
export function stepBullets(bullets: Bullet[], ship: Vec3, terrain: Terrain, dt: number): number {
  let damage = 0;
  for (let i = bullets.length - 1; i >= 0; i--) {
    const b = bullets[i]!;
    b.prevPos = b.pos;
    b.pos = { x: b.pos.x + b.vel.x * dt, y: b.pos.y + b.vel.y * dt, z: b.pos.z + b.vel.z * dt };
    b.lifeSec -= dt;
    const hit = Math.hypot(b.pos.x - ship.x, b.pos.y - ship.y, b.pos.z - ship.z) <= SHIP.hitRadius;
    if (hit) damage += b.damage;
    if (hit || b.lifeSec <= 0 || terrain.isSolid(b.pos)) bullets.splice(i, 1);
  }
  return damage;
}
