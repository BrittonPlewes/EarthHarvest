import { propDef } from '../config/props';
import { SPILLS } from '../config/spills';
import { dist2d } from '../core/math';
import type { PropEntity } from '../entities/liftable';
import type { Puddle } from '../entities/structure';
import { blast, burn, footprint, topOf, type WreckingContext } from './wrecking';

/** A tank that breaks higher up than this has landed on a building. */
const ROOF_HEIGHT = 2;

/** Whether a landing that took away this much speed breaks it. */
export const breaksOpen = (p: PropEntity, lostSpeed: number): boolean => {
  const { spills } = propDef(p.prop);
  return spills !== undefined && lostSpeed >= SPILLS[spills].breakSpeed;
};

/** Breaks a tank, and lets out what was in it. */
export function burstTank(tank: PropEntity, ctx: WreckingContext): void {
  const kind = propDef(tank.prop).spills;
  const index = ctx.items.indexOf(tank);
  if (!kind || index < 0) return;
  ctx.items.splice(index, 1);
  ctx.world.removeRigidBody(tank.body);
  const { town } = ctx;
  const pos = { ...tank.pos };
  const { radius, lifeSec } = SPILLS[kind].puddle;
  const ground = ctx.terrain.heightAt(pos.x, pos.z);
  const on = pos.y - ground < ROOF_HEIGHT ? null : town.structures.find((s) => !s.wrecked && dist2d(s.pos, pos) < Math.max(footprint(s).x, footprint(s).z)) ?? null;
  const puddle: Puddle = { id: town.nextBurst++, kind, pos: { ...pos, y: on ? on.pos.y + topOf(on) : ground }, on, radius, lifeSec, ageSec: 0, tickSec: 0 };
  town.puddles.push(puddle);
  town.bursts.push({ id: town.nextBurst++, kind: kind === 'fire' ? 'explosion' : 'splat', pos, size: kind === 'fire' ? SPILLS.fire.blast.radius * 0.5 : radius * 0.7, ageSec: 0 });
  ctx.emit({ type: 'tank-burst', name: tank.name, spill: kind });
  if (kind === 'fire') {
    ctx.lights.push({ pos, def: SPILLS.fire.light, isOn: () => puddle.ageSec < lifeSec });
    blast(pos, null, SPILLS.fire.blast, ctx);
  } else {
    stink(puddle, SPILLS.slime.sickSec, ctx);
  }
}

/** Covers everybody in the cloud. Those who were hit before only get another whiff. */
function stink({ pos, radius }: Puddle, sec: number, ctx: WreckingContext): void {
  const { blindSec, valueShare } = SPILLS.slime;
  for (const p of ctx.items) {
    if (p.kind !== 'person' || p.npc.mode === 'hidden' || p.npc.mode === 'lifted' || dist2d(p.pos, pos) > radius) continue;
    p.npc.sickSec = Math.max(p.npc.sickSec, sec);
    if (p.slimed) continue;
    p.slimed = true;
    p.name = `Smelly ${p.name.toLowerCase()}`;
    p.value = Math.ceil(p.value * valueShare);
  }
  for (const v of ctx.pursuit.pursuers) if (dist2d(v.pos, pos) < radius + 1) v.blindSec = Math.max(v.blindSec, blindSec);
}

/** Sets off tanks next to an explosion, spreads the misery, and lets it all dry up in the end. */
export function stepSpills(ctx: WreckingContext): void {
  const { town, dt } = ctx;
  for (const p of [...ctx.items]) {
    if (p.kind !== 'prop' || p.fuseSec === undefined) continue;
    p.fuseSec -= dt;
    if (p.fuseSec <= 0 && !ctx.held.includes(p)) burstTank(p, ctx);
  }
  for (const p of town.puddles) {
    p.ageSec += dt;
    if (p.on) p.pos.y = p.on.pos.y + topOf(p.on); // comes down along with the roof
    if (p.kind === 'slime') {
      stink(p, SPILLS.slime.whiffSec, ctx);
      continue;
    }
    // Nobody stays calm next to a fire.
    for (const i of ctx.items) if (i.kind === 'person' && !i.npc.orders && i.npc.mode === 'walking' && dist2d(i.pos, p.pos) < p.radius + 2) i.npc.awareness = 1;
    p.tickSec += dt;
    if (p.tickSec < SPILLS.fire.burn.tickSec) continue;
    p.tickSec = 0;
    burn(p.pos, p.radius, SPILLS.fire.burn.damage, ctx);
  }
  town.puddles = town.puddles.filter((p) => p.ageSec < p.lifeSec);
}
