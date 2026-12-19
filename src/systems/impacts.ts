import { DAMAGE } from '../config/damage';
import type { Liftable } from '../entities/liftable';
import type { Pursuer } from '../entities/pursuer';
import { areTouching } from '../physics/physics';
import type { PursuitContext, PursuitState } from './pursuit';
import { damageVehicle } from './vehicles';

/** Damage to a vehicle from its own fall, when its speed is suddenly gone. */
export const fallDamage = (lostSpeed: number): number =>
  Math.max(0, lostSpeed - DAMAGE.safeFallSpeed) * DAMAGE.perFallSpeed;
/** Damage to whatever something lands on. */
export const crushDamage = (massKg: number, speed: number): number =>
  speed < DAMAGE.crushSpeed ? 0 : massKg * speed * DAMAGE.perMomentum;

/** Finds everything that just landed, and hurts the vehicles involved. Runs after physics has stepped. */
export function stepImpacts(state: PursuitState, ctx: PursuitContext): void {
  const { pursuers } = state;
  const fallers: Liftable[] = [...ctx.items.filter((i) => i.kind === 'prop'), ...pursuers.filter((p) => p.loose)];
  const hits: [Pursuer, number][] = [];
  for (const f of fallers) {
    const before = f.fallSpeed;
    f.fallSpeed = Math.max(0, -f.body.linvel().y);
    if (!f.landing) {
      if (before - f.fallSpeed < DAMAGE.startSpeed) continue;
      f.landing = { speed: before, steps: 0, hit: new Set() };
    }
    const { landing } = f;
    for (const p of pursuers) if (p !== f && areTouching(ctx.world, f.body, p.body)) landing.hit.add(p);
    if (++landing.steps < DAMAGE.landingSteps && f.fallSpeed > DAMAGE.landedSpeed) continue;
    f.landing = null;
    const lost = landing.speed - f.fallSpeed;
    for (const p of landing.hit) {
      hits.push([p, crushDamage(f.massKg, lost)]);
      if (f.kind === 'vehicle') hits.push([f, crushDamage(p.massKg, lost)]); // a crash hurts both
    }
    if (f.kind === 'vehicle' && f.air === 'falling') {
      const survives = ctx.terrain.isOnMesa(f.pos) ? f.health - DAMAGE.strandedHealth : Infinity;
      hits.push([f, Math.min(fallDamage(lost), Math.max(0, survives))]);
    }
  }
  for (const [p, amount] of hits) damageVehicle(state, p, amount, ctx);
}
