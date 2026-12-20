import type RAPIER from '@dimforge/rapier3d-compat';
import type { SpillKind } from '../config/spills';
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
  kind: 'hit' | 'collapse' | 'explosion' | 'splat';
  pos: Vec3;
  /** Roughly how wide it is, in meters. */
  size: number;
  ageSec: number;
}

/** What a broken tank leaves behind for a while: a fire, or a stinking cloud. */
export interface Puddle {
  id: number;
  kind: SpillKind;
  pos: Vec3;
  /** The building it landed on, if it is up on a roof. */
  on: Structure | null;
  radius: number;
  ageSec: number;
  lifeSec: number;
  /** Since a fire last did damage. */
  tickSec: number;
}

/** Everything that can be wrecked, and the crashes of the last moments. */
export interface Town {
  structures: Structure[];
  bursts: Burst[];
  puddles: Puddle[];
  nextBurst: number;
}

export const createTown = (): Town => ({ structures: [], bursts: [], puddles: [], nextBurst: 0 });
