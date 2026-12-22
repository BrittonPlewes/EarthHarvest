import type RAPIER from '@dimforge/rapier3d-compat';
import type { PropId } from '../config/props';
import type { Quat, Vec2, Vec3 } from '../core/math';
import type { AwarenessLevel } from '../systems/npc/awareness';
import type { Shelter } from '../systems/npc/npcWorld';
import type { Pursuer } from './pursuer';
import type { Structure } from './structure';

/** walking → lifted → falling → dazed → walking, or walking → hidden → walking */
export type NpcMode = 'walking' | 'hidden' | 'lifted' | 'falling' | 'dazed';

/** How somebody on board the mothership gets to an airlock. */
export interface Escape {
  /** Until they notice that their cell is open. */
  delaySec: number;
  airlock: number;
  /** The way there. Worked out again after they have been moved. */
  stops: readonly Vec2[] | null;
  next: number;
  /** Until the next dance, for those who can't help it. Below zero while dancing. */
  danceSec: number;
  /** In the airlock, waiting for the door to open. */
  waiting: boolean;
}

export interface NpcState {
  archetype: string;
  mode: NpcMode;
  /** Seconds spent in the current mode (or at rest, while falling). */
  timer: number;
  home: Vec2;
  /** How far they stray from home. */
  roam: number;
  /** The stops of their round, and which one is next, if they patrol. */
  /** With `once`, they stay at the last stop instead of going round again. */
  route: { stops: readonly Vec2[]; next: number; once?: boolean } | null;
  /** Where they turn to face when standing about, if anywhere. */
  faces: Vec2 | null;
  /** 0 = relaxed, 1 = panic. */
  awareness: number;
  level: AwarenessLevel;
  /** 1 right after a panic, then slowly fading. Makes them quicker to alarm. */
  nerves: number;
  /** Where they are hiding, if they are. */
  shelter: Shelter | null;
  /** Indoors since the start of the night, and in no hurry to leave. */
  settled: boolean;
  /** Seconds spent phoning since they went into hiding. Null once the call is made. */
  callingSec: number | null;
  /** Set by behaviors each step; the NPC system turns it into motion. */
  wish: Vec2;
  yaw: number;
  /** Where they want to face. Those who turn slowly get there a bit later. */
  heading: number;
  /** What they do with their body while standing still. Set by behaviors each step. */
  gesture: 'dance' | 'wave' | 'aim' | 'graze' | 'sick' | 'film' | 'shout' | 'bow' | null;
  wander: { target: Vec2 | null; waitSec: number; walkSec: number };
  /** For officers: where to go and what to look at. Set by the pursuit system. */
  orders: { goal: Vec2 | null; aiming: boolean } | null;
  /** True while they hold a flashlight on the ship. */
  shining: boolean;
  /** Too busy gagging to do anything else, for this long. */
  sickSec: number;
  /** For those with a gun of their own. */
  reloadSec: number;
  /** Seconds of the ship on tape. Below zero while they are busy sending it. */
  filmSec: number;
  /** Locked in a cell of the mothership, behind a field that the beam can't get through. */
  contained: boolean;
  /** On the run on board the mothership. */
  escape: Escape | null;
  /** For the hive's own, on board the mothership: what they are up to. */
  guard: 'honor' | 'aim' | 'fight' | null;
  /** Steering around obstacles. */
  detour: { blockedSec: number; sec: number; angle: number };
}

export interface LiftableBase {
  id: number;
  name: string;
  massKg: number;
  value: number;
  body: RAPIER.RigidBody;
  /** Transforms from the last two steps, so rendering can interpolate. */
  pos: Vec3;
  prevPos: Vec3;
  rot: Quat;
  prevRot: Quat;
  /** How fast it was falling in the last step. */
  fallSpeed: number;
  /** While it is hitting something: its speed before, how long ago that was, and what it touched. */
  landing: { speed: number; steps: number; hit: Set<Pursuer | Structure> } | null;
}
export interface PersonEntity extends LiftableBase {
  kind: 'person';
  npc: NpcState;
  /** Index into the archetype's shirt colors. */
  shirt: number;
  /** Covered in sewage. */
  slimed?: boolean;
}
export interface PropEntity extends LiftableBase {
  kind: 'prop';
  prop: PropId;
  /** Counts down to breaking open, after an explosion nearby. */
  fuseSec?: number;
}

/** Anything the tractor beam can pick up. */
export type Liftable = PersonEntity | PropEntity | Pursuer;

/** People in hiding are out of reach, and so are those behind a containment field. */
export const isReachable = (e: Liftable): boolean => e.kind !== 'person' || (e.npc.mode !== 'hidden' && !e.npc.contained);

export function initialTransform(body: RAPIER.RigidBody): Pick<LiftableBase, 'pos' | 'prevPos' | 'rot' | 'prevRot' | 'fallSpeed' | 'landing'> {
  const pos = body.translation();
  const rot = body.rotation();
  return { pos, prevPos: pos, rot, prevRot: rot, fallSpeed: 0, landing: null };
}

export function syncTransform(e: Liftable): void {
  e.prevPos = e.pos;
  e.prevRot = e.rot;
  e.pos = e.body.translation();
  e.rot = e.body.rotation();
}
