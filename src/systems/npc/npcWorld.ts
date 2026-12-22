import type { SceneryKind } from '../../config/props';
import type { SimEvent } from '../../core/events';
import type { DisguiseDef } from '../../config/disguises';
import type { NpcArchetype } from '../../config/npcs';
import type { Vec2, Vec3 } from '../../core/math';
import type { PersonEntity } from '../../entities/liftable';
import type { Burst } from '../../entities/structure';
import type { Terrain } from '../../world/terrain';

export interface Shelter extends Vec3 {
  kind: SceneryKind;
  name: string;
  capacity: number;
  /** How close to the door (where the shelter's position is) someone must get to slip inside. */
  enterRadius: number;
  occupants: number;
  /** Whoever ran inside most recently, until somebody in there reacts to it. */
  entered: PersonEntity | null;
  /** Seconds the people inside have spent getting ready to fight back, or null. */
  rallySec: number | null;
}

/** What people can perceive and interact with. Rebuilt by the simulation every step. */
export interface NpcWorld {
  ship: Vec3;
  beamOn: boolean;
  /** The person being lifted right now, if any. */
  victim: PersonEntity | null;
  /** How well lit the ship is, 0..1. */
  exposure: number;
  /** What the ship looks like, if not like itself. People don't recognize it then. */
  disguise: DisguiseDef | null;
  people: readonly PersonEntity[];
  shelters: Shelter[];
  /** Crashes and explosions of the last moments. */
  bursts: readonly Burst[];
  terrain: Terrain;
  halfSize: number;
  /** Calls take this many times as long as usual. */
  callTime: number;
  /** Someone got through to the authorities from this spot. */
  reportCall: (at: Vec2) => void;
  /** How fast the hive's guards shoot, 1 = as usual. */
  fury: number;
  /** Someone standing here fires at the ship. */
  shoot: (from: Vec3, gun: NonNullable<NpcArchetype['gun']>) => void;
  emit: (e: SimEvent) => void;
}
