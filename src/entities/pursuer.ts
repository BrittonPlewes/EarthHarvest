import type { Vec2, Vec3 } from '../core/math';
import type { LiftableBase, PersonEntity } from './liftable';

/** Somebody in a vehicle. They look the same when they get out again. */
export interface Rider {
  id: number;
  shirt: number;
  /** Counts down to their next shot from the back of a truck. */
  reloadSec: number;
}

/** A vehicle that hunts the ship. The beam can pick it up, but it never fits aboard. */
export interface Pursuer extends LiftableBase {
  kind: 'vehicle';
  def: string;
  /** Index of the response tier that summoned it, or null if it was not summoned by heat. */
  tier: number | null;
  yaw: number;
  speed: number;
  mode: 'parked' | 'searching' | 'chasing' | 'leaving' | 'abandoned' | 'stranded' | 'wrecked';
  /** Where it is driving to. */
  goal: Vec2;
  /** 0..1: how sure it is that it sees the ship. */
  sighting: number;
  /** Whether it has a clear view of the ship right now. */
  sees: boolean;
  /** Seconds spent searching since it last saw the ship. */
  searchSec: number;
  /** Officers riding along, the driver first, and those out on foot. */
  aboard: Rider[];
  officers: { person: PersonEntity; reloadSec: number }[];
  health: number;
  air: 'grounded' | 'lifted' | 'falling';
  /** True while physics moves it: in the air, or out of action. Otherwise it is driven. */
  loose: boolean;
  /** Seconds spent at rest, and in total, since it was dropped. */
  restSec: number;
  fallSec: number;
  /** The crew is shaken and does nothing for this long. */
  stunSec: number;
  /** The windshield is covered: they see nothing for this long. */
  blindSec: number;
  /** Seconds since it was put out of action. */
  outSec: number;
  /** Counts up while stopping to let the crew out, or while waiting for them. */
  crewSec: number;
  recalling: boolean;
  stuckSec: number;
  /** Where it was when that started counting. */
  stuckAt: Vec2;
  reverseSec: number;
  /** Times it got stuck in a row, and how long ago the last one was. It tries harder each time. */
  jams: number;
  sinceJamSec: number;
}

export interface Bullet {
  id: number;
  pos: Vec3;
  prevPos: Vec3;
  vel: Vec3;
  damage: number;
  lifeSec: number;
  ray: boolean;
}
