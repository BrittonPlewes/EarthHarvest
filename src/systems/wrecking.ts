import { OBSTACLES, propDef } from '../config/props';
import { SPILLS } from '../config/spills';
import { WRECKING } from '../config/structures';
import { clamp01, dist2d, type Vec3 } from '../core/math';
import type { Liftable, PersonEntity } from '../entities/liftable';
import type { Burst, Structure, Town } from '../entities/structure';
import { addObstacle } from '../physics/physics';
import type { SceneryItem } from '../world/generateLevel';
import type { LightSource } from './exposure';
import { leaveShelter } from './npc/hiding';
import { knockDown } from './npc/npcSystem';
import type { Shelter } from './npc/npcWorld';
import type { PursuitContext, PursuitState } from './pursuit';
import { damageVehicle } from './vehicles';

/** What wrecking something can affect, besides the town itself. */
export interface WreckingContext extends PursuitContext {
  town: Town;
  pursuit: PursuitState;
  shelters: Shelter[];
  /** Whatever hangs in the beam. */
  held: readonly Liftable[];
  lights: LightSource[];
  /** Brings out whatever was hidden in a building. */
  reveal: (item: SceneryItem) => void;
}

/** How high a building is above the ground, also when it is a ruin. */
export const topOf = ({ item, def, wrecked }: Structure): number => OBSTACLES[item.kind].halfHeight * 2 * item.scale * (wrecked ? def.rubble : 1);

/** Half its size across and along. */
export function footprint({ item }: Structure): { x: number; z: number } {
  const shape = OBSTACLES[item.kind];
  return 'radius' in shape ? { x: shape.radius, z: shape.radius } : { x: shape.halfWidth, z: shape.halfLength };
}

function addBurst(town: Town, s: Structure, kind: Burst['kind']): void {
  const { x, z } = footprint(s);
  const size = kind === 'explosion' ? (s.def.blast?.radius ?? 1) * 0.5 : Math.max(x, z) * (kind === 'hit' ? 0.4 : 1);
  const height = OBSTACLES[s.item.kind].halfHeight * (kind === 'hit' ? 2 : 1);
  town.bursts.push({ id: town.nextBurst++, kind, pos: { ...s.pos, y: s.pos.y + height }, size, ageSec: 0 });
}

export function damageStructure(s: Structure, amount: number, ctx: WreckingContext): void {
  if (s.wrecked || s.fuseSec !== null || amount < WRECKING.minHit) return;
  s.health = Math.max(0, s.health - amount);
  if (s.health > 0) {
    addBurst(ctx.town, s, 'hit');
    ctx.emit({ type: 'structure-damaged', name: s.def.name });
  } else if (s.def.blast) {
    s.fuseSec = WRECKING.fuseSec;
  } else {
    wreck(s, ctx);
  }
}

function wreck(s: Structure, ctx: WreckingContext): void {
  const { item, def } = s;
  s.wrecked = true;
  s.health = 0;
  if (s.collider) ctx.world.removeCollider(s.collider, true);
  const shape = OBSTACLES[item.kind];
  s.collider =
    def.rubble > 0
      ? addObstacle(ctx.world, { ...shape, halfHeight: shape.halfHeight * def.rubble }, s.pos, item.yaw, item.scale)
      : null;
  addBurst(ctx.town, s, def.blast ? 'explosion' : 'collapse');
  ctx.emit({ type: 'structure-wrecked', name: def.name, people: throwOut(s, ctx), blast: def.blast !== undefined });
  ctx.terrain.collapse(item, def.rubble);
  ctx.reveal(item);
  if (def.blast) blast(s.pos, s, def.blast, ctx);
}

/** Leaves everyone who was inside lying around it. Returns how many there were. */
function throwOut(s: Structure, ctx: WreckingContext): number {
  const { shelter } = s;
  if (!shelter) return 0;
  s.shelter = null;
  ctx.shelters.splice(ctx.shelters.indexOf(shelter), 1);
  const people = ctx.items.filter((i): i is PersonEntity => i.kind === 'person' && i.npc.shelter === shelter);
  const half = footprint(s);
  const { yaw } = s.item;
  const turn = ctx.rng.range(0, Math.PI * 2);
  people.forEach((p, i) => {
    const a = turn + (i / people.length) * Math.PI * 2;
    const right = Math.cos(a) * (half.x + WRECKING.clearance);
    const ahead = Math.sin(a) * (half.z + WRECKING.clearance);
    const offset = {
      x: Math.cos(yaw) * right + Math.sin(yaw) * ahead,
      z: -Math.sin(yaw) * right + Math.cos(yaw) * ahead,
    };
    const spot = ctx.terrain.pushOut({ x: s.pos.x + offset.x, z: s.pos.z + offset.z }, 1);
    leaveShelter(p);
    p.npc.awareness = 1;
    p.npc.level = 'aware';
    p.body.setTranslation({ ...spot, y: ctx.terrain.heightAt(spot.x, spot.z) + 1.5 }, true);
    const away = Math.hypot(offset.x, offset.z);
    const { out, up } = WRECKING.thrown;
    knockDown(p, { x: (offset.x / away) * out, y: up, z: (offset.z / away) * out });
  });
  return people.length;
}

/** Eats away at buildings in a fire, without the noise of a crash. */
export function burn(at: Vec3, radius: number, damage: number, ctx: WreckingContext): void {
  for (const s of ctx.town.structures) {
    const half = footprint(s);
    if (s.wrecked || s.fuseSec !== null || dist2d(s.pos, at) > radius + Math.max(half.x, half.z) * 0.7) continue;
    if (s.health > damage) s.health -= damage;
    else damageStructure(s, Math.max(damage, WRECKING.minHit), ctx);
  }
}

/** Hurts and knocks over everything nearby, except for the building that blew up, if it was one. */
export function blast(from: Vec3, source: Structure | null, { radius, damage }: { radius: number; damage: number }, ctx: WreckingContext): void {
  /** 1 right at the explosion, 0 at the edge. `reach` is the size of the thing that is hit. */
  const strength = (at: { x: number; z: number }, reach: number): number =>
    clamp01(1 - Math.max(0, dist2d(from, at) - reach) / radius);
  for (const s of ctx.town.structures) {
    const half = footprint(s);
    if (s !== source) damageStructure(s, damage * strength(s.pos, Math.max(half.x, half.z) * 0.7), ctx);
  }
  for (const p of [...ctx.pursuit.pursuers]) damageVehicle(ctx.pursuit, p, damage * strength(p.pos, 1.5), ctx);
  for (const p of ctx.items) {
    const power = strength(p.pos, 0);
    if (power === 0 || (p.kind === 'person' && p.npc.mode !== 'walking' && p.npc.mode !== 'dazed')) continue;
    const d = dist2d(p.pos, from) || 1;
    const out = (WRECKING.blasted.out * power) / d;
    const velocity = { x: (p.pos.x - from.x) * out, y: WRECKING.blasted.up * power, z: (p.pos.z - from.z) * out };
    if (p.kind === 'person') knockDown(p, velocity);
    else if (!ctx.held.includes(p) && p.kind === 'prop') {
      p.body.setLinvel(velocity, true);
      if (propDef(p.prop).spills && power >= SPILLS.chain.power) p.fuseSec ??= SPILLS.chain.fuseSec;
    }
  }
}

/** Burns down fuses, and lets the dust settle. */
export function stepWrecking(ctx: WreckingContext): void {
  const { town, dt } = ctx;
  for (const s of town.structures) {
    if (s.fuseSec === null) continue;
    s.fuseSec -= dt;
    if (s.fuseSec > 0) continue;
    s.fuseSec = null;
    wreck(s, ctx);
  }
  for (const b of town.bursts) b.ageSec += dt;
  town.bursts = town.bursts.filter((b) => b.ageSec < WRECKING.burstSec);
}
