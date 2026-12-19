import type { NpcArchetype } from '../../../config/npcs';
import type { Rng } from '../../../core/rng';
import type { PersonEntity } from '../../../entities/liftable';
import type { NpcWorld } from '../npcWorld';

export interface BehaviorContext {
  person: PersonEntity;
  archetype: NpcArchetype;
  world: NpcWorld;
  rng: Rng;
  dt: number;
}

/**
 * One reusable piece of conduct. It steers a person by setting `person.npc.wish`.
 * Returns true if it took charge, so the behaviors listed after it are skipped.
 */
export type Behavior = (ctx: BehaviorContext) => boolean;
