import { AWARENESS } from '../../config/awareness';
import { getArchetype } from '../../config/npcs';
import { WRECKING } from '../../config/structures';
import { clamp01, dist2d, lerp, type Vec3 } from '../../core/math';
import type { PersonEntity } from '../../entities/liftable';
import type { NpcWorld } from './npcWorld';

export interface Alarm {
  /** How close the cause is: 0 at the edge of perception, 1 at point-blank range. */
  closeness: number;
  /** Awareness gained per second at point-blank range, before the archetype's senses. */
  rate: number;
}

/** Something that alarms people. */
export type Stimulus = (person: PersonEntity, world: NpcWorld) => Alarm;

const NOTHING: Alarm = { closeness: 0, rate: 0 };
const falloff = (distance: number, radius: number): number => clamp01(1 - distance / radius);

/** Out of range, or behind a mesa. */
const hidden = (p: PersonEntity, at: Vec3, radius: number, w: NpcWorld): boolean =>
  dist2d(p.pos, at) >= radius || w.terrain.blocks(p.pos, at);

/** How far this person can see the ship. Those with a flashlight see further where they point it. */
function sight(p: PersonEntity, w: NpcWorld): number {
  const { radiusDark, radiusBright } = AWARENESS.ship;
  const radius = lerp(radiusDark, radiusBright, w.exposure);
  const { watch } = getArchetype(p.npc.archetype);
  if (!watch) return radius;
  const off = Math.atan2(w.ship.x - p.pos.x, w.ship.z - p.pos.z) - p.npc.yaw;
  return Math.cos(off) > Math.cos(watch.angle) ? radius + watch.extraReach : radius;
}

/** Register new stimuli here. Each archetype can react to them more or less strongly. */
export const STIMULI = {
  ship: (p, w) => {
    if (w.disguise) return NOTHING;
    const c = AWARENESS.ship;
    const radius = sight(p, w);
    if (hidden(p, w.ship, radius, w)) return NOTHING;
    return { closeness: falloff(dist2d(p.pos, w.ship), radius), rate: lerp(c.rateDark, c.rateBright, w.exposure) };
  },
  beam: (p, w) =>
    w.beamOn && !hidden(p, w.ship, AWARENESS.beam.radius, w)
      ? { closeness: falloff(dist2d(p.pos, w.ship), AWARENESS.beam.radius), rate: AWARENESS.beam.rate }
      : NOTHING,
  witness: (p, w) =>
    w.victim && w.victim !== p && !hidden(p, w.victim.pos, AWARENESS.witness.radius, w)
      ? { closeness: falloff(dist2d(p.pos, w.victim.pos), AWARENESS.witness.radius), rate: AWARENESS.witness.rate }
      : NOTHING,
  // Noise goes around corners, so mesas don't block it.
  crash: (p, w) => {
    const { sec, rate } = AWARENESS.crash;
    let closeness = 0;
    for (const b of w.bursts) {
      if (b.ageSec < sec) closeness = Math.max(closeness, falloff(dist2d(p.pos, b.pos), WRECKING.noise[b.kind]));
    }
    return { closeness, rate };
  },
} satisfies Record<string, Stimulus>;

export type StimulusId = keyof typeof STIMULI;

/** Whether this person can make out the ship at all in the current light. */
export const seesShip = (p: PersonEntity, w: NpcWorld): boolean => STIMULI.ship(p, w).closeness > 0;

/**
 * Alarm spreading from neighbors. It only pulls someone up toward a more worried
 * neighbor's level, so a group can't keep itself frightened forever.
 */
export function crowdPull(p: PersonEntity, people: readonly PersonEntity[]): number {
  const { radius, rate } = AWARENESS.crowd;
  let strongest = 0;
  for (const other of people) {
    if (other === p || other.npc.mode !== 'walking') continue;
    if (other.npc.awareness < AWARENESS.stages.suspicious) continue;
    const gap = other.npc.awareness - p.npc.awareness;
    if (gap > 0) strongest = Math.max(strongest, gap * falloff(dist2d(p.pos, other.pos), radius));
  }
  return strongest * rate;
}
