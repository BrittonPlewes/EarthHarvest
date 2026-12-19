import type RAPIER from '@dimforge/rapier3d-compat';
import type { StructureDef } from '../config/structures';
import type { Vec3 } from '../core/math';
import type { Shelter } from '../systems/npc/npcWorld';
import type { SceneryItem } from '../world/generateLevel';

/** A building or parked vehicle that can be wrecked. */
export interface Structure {
  kind: 'structure';
  item: SceneryItem;
  def: StructureDef;
  /** The middle of its foot, on the ground. */
  pos: Vec3;
  health: number;
  wrecked: boolean;
  /** Seconds until it blows up, or null. */
  fuseSec: number | null;
  /** Gone if nothing is left that blocks the way. */
  collider: RAPIER.Collider | null;
  /** The hiding place it offers, if any. */
  shelter: Shelter | null;
}

/** A crash that just happened: it throws up dust and makes noise. */
export interface Burst {
  id: number;
  kind: 'hit' | 'collapse' | 'explosion';
  pos: Vec3;
  /** Roughly how wide it is, in meters. */
  size: number;
  ageSec: number;
}

/** Everything that can be wrecked, and the crashes of the last moments. */
export interface Town {
  structures: Structure[];
  bursts: Burst[];
  nextBurst: number;
}

export const createTown = (): Town => ({ structures: [], bursts: [], nextBurst: 0 });
