import { AWARENESS } from '../../config/awareness';
import type { NpcArchetype } from '../../config/npcs';
import { clamp01, dist2d, lerp } from '../../core/math';
import type { PersonEntity } from '../../entities/liftable';
import type { NpcWorld } from './npcWorld';
import { crowdPull, STIMULI, type StimulusId } from './stimuli';

/** Stages of concern, from calm to panic. */
export type AwarenessLevel = 'relaxed' | 'curious' | 'suspicious' | 'alarmed' | 'aware';

/** Panic lasts until awareness drops below "alarmed"; it then subsides stage by stage. */
export function nextLevel(current: AwarenessLevel, awareness: number): AwarenessLevel {
  const { curious, suspicious, alarmed } = AWARENESS.stages;
  if (awareness >= 1) return 'aware';
  if (awareness >= alarmed) return current === 'aware' ? 'aware' : 'alarmed';
  if (awareness >= suspicious) return 'suspicious';
  return awareness >= curious ? 'curious' : 'relaxed';
}

/** The most worried someone can get from something at this closeness. */
export const alarmCeiling = (closeness: number): number =>
  lerp(AWARENESS.ceiling.far, 1, clamp01(closeness / AWARENESS.ceiling.panicCloseness));

/** Whether the ship is far enough away to think about coming out. A harmless cloud is fine too. */
export const isSafe = (p: PersonEntity, world: NpcWorld): boolean =>
  world.disguise !== null || dist2d(p.pos, world.ship) >= AWARENESS.comeOut.distance;

export function stepAwareness(p: PersonEntity, archetype: NpcArchetype, world: NpcWorld, dt: number): void {
  const { npc } = p;
  // Nobody calms down in midair, or while the ship still hovers over their hiding place.
  if (npc.mode !== 'walking' && !(npc.mode === 'hidden' && isSafe(p, world))) return;
  let gain = 0;
  let closest = 0;
  let crowd = 0;
  if (npc.mode === 'walking') {
    for (const id of Object.keys(STIMULI) as StimulusId[]) {
      const { closeness, rate } = STIMULI[id](p, world);
      gain += closeness * rate * archetype.senses[id];
      closest = Math.max(closest, closeness);
    }
    gain *= 1 + npc.nerves * AWARENESS.nerves.extraSense;
    crowd = crowdPull(p, world.people) * archetype.senses.crowd;
  }
  const ceiling = closest > 0 ? alarmCeiling(closest) : 0;
  if (gain > 0 && npc.awareness < ceiling) npc.awareness = Math.min(ceiling, npc.awareness + gain * dt);
  else npc.awareness = Math.max(ceiling, npc.awareness - AWARENESS.decay * dt);
  npc.awareness = clamp01(npc.awareness + crowd * dt);

  npc.level = nextLevel(npc.level, npc.awareness);
  npc.nerves = npc.level === 'aware' ? 1 : Math.max(0, npc.nerves - dt / AWARENESS.nerves.fadeSec);
}
