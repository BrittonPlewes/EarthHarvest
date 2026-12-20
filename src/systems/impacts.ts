import { DAMAGE } from '../config/damage';
import { dist2d } from '../core/math';
import type { Liftable, PropEntity } from '../entities/liftable';
import type { Pursuer } from '../entities/pursuer';
import type { Structure } from '../entities/structure';
import { areTouching } from '../physics/physics';
import { breaksOpen, burstTank } from './spills';
import { damageVehicle } from './vehicles';
import { damageStructure, type WreckingContext } from './wrecking';

/** Nothing that can be wrecked reaches further than this from its middle, give or take a car. */
const NEARBY = 12;

/** Damage to a vehicle from its own fall, when its speed is suddenly gone. */
export const fallDamage = (lostSpeed: number): number =>
  Math.max(0, lostSpeed - DAMAGE.safeFallSpeed) * DAMAGE.perFallSpeed;
/** Damage to whatever something lands on. */
export const crushDamage = (massKg: number, speed: number): number =>
  speed < DAMAGE.crushSpeed ? 0 : massKg * speed * DAMAGE.perMomentum;

/** Finds everything that just landed, and hurts the vehicles and buildings involved. Runs after physics has stepped. */
export function stepImpacts(ctx: WreckingContext): void {
  const state = ctx.pursuit;
  const { pursuers } = state;
  const fallers: Liftable[] = [...ctx.items.filter((i) => i.kind === 'prop'), ...pursuers.filter((p) => p.loose)];
  const hits: [Pursuer | Structure, number][] = [];
  const broken: PropEntity[] = [];
  for (const f of fallers) {
    const before = f.fallSpeed;
    f.fallSpeed = Math.max(0, -f.body.linvel().y);
    if (!f.landing) {
      if (before - f.fallSpeed < DAMAGE.startSpeed) continue;
      f.landing = { speed: before, steps: 0, hit: new Set() };
    }
    const { landing } = f;
    for (const p of pursuers) if (p !== f && areTouching(ctx.world, f.body.collider(0), p.body.collider(0))) landing.hit.add(p);
    for (const s of ctx.town.structures) {
      if (s.wrecked || !s.collider || dist2d(s.pos, f.pos) > NEARBY) continue;
      if (areTouching(ctx.world, f.body.collider(0), s.collider)) landing.hit.add(s);
    }
    if (++landing.steps < DAMAGE.landingSteps && f.fallSpeed > DAMAGE.landedSpeed) continue;
    f.landing = null;
    const lost = landing.speed - f.fallSpeed;
    // The beam catches things softly.
    if (f.kind === 'prop' && !ctx.held.includes(f) && breaksOpen(f, lost)) broken.push(f);
    for (const p of landing.hit) {
      hits.push([p, crushDamage(f.massKg, lost)]);
      if (f.kind === 'vehicle' && p.kind === 'vehicle') hits.push([f, crushDamage(p.massKg, lost)]); // a crash hurts both
    }
    if (f.kind === 'vehicle' && f.air === 'falling') {
      const survives = ctx.terrain.isOnMesa(f.pos) ? f.health - DAMAGE.strandedHealth : Infinity;
      hits.push([f, Math.min(fallDamage(lost), Math.max(0, survives))]);
    }
  }
  for (const [p, amount] of hits) {
    if (p.kind === 'vehicle') damageVehicle(state, p, amount, ctx);
    else damageStructure(p, amount, ctx);
  }
  for (const tank of broken) burstTank(tank, ctx);
}
