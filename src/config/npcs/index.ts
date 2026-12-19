import type { AwarenessLevel } from '../../systems/npc/awareness';
import type { BehaviorId } from '../../systems/npc/behaviors';
import type { StimulusId } from '../../systems/npc/stimuli';

/**
 * A kind of person, described entirely as data.
 * To add one: add an entry here, then list it in a level's roster.
 */
export interface NpcArchetype {
  name: string;
  massKg: number;
  value: number;
  walkSpeed: number;
  runSpeed: number;
  /** How far they stray from where they spawned. */
  wanderRadius: number;
  pauseSec: [number, number];
  /** How strongly each stimulus affects them. 1 = average. */
  senses: Record<StimulusId, number>;
  /** How far they will run to reach a shelter. */
  shelterRange: number;
  /** What they do at each awareness level. The first behavior that applies wins. */
  behaviors: Record<AwarenessLevel, readonly BehaviorId[]>;
  look: { shirts: readonly number[]; scale: number; policeCap?: boolean };
}

/** Ordinary people: look, worry, back off, then run for cover. */
const CIVILIAN: NpcArchetype['behaviors'] = {
  relaxed: ['wander'],
  curious: ['glance', 'wander'],
  suspicious: ['stare'],
  alarmed: ['retreat', 'stare'],
  aware: ['hideInShelter', 'fleeShip'],
};

/** Trained people who do as they are told, however frightening things get. */
const ON_DUTY: NpcArchetype['behaviors'] = {
  relaxed: ['followOrders'],
  curious: ['followOrders'],
  suspicious: ['followOrders'],
  alarmed: ['followOrders'],
  aware: ['followOrders'],
};

export const NPC_ARCHETYPES: Readonly<Record<string, NpcArchetype>> = {
  camper: {
    name: 'Camper',
    massKg: 70,
    value: 10,
    walkSpeed: 1.6,
    runSpeed: 4.2,
    senses: { ship: 0.8, beam: 0.8, witness: 1 },
    shelterRange: 35,
    wanderRadius: 8,
    pauseSec: [1, 4],
    behaviors: CIVILIAN,
    look: { shirts: [0xff7a59, 0x4ecdc4, 0xffd166, 0xc792ea], scale: 1 },
  },
  hiker: {
    name: 'Hiker',
    massKg: 80,
    value: 12,
    walkSpeed: 2.6,
    runSpeed: 5.5,
    senses: { ship: 1.2, beam: 1, witness: 1 },
    shelterRange: 30,
    wanderRadius: 22,
    pauseSec: [0.2, 1.5],
    behaviors: CIVILIAN,
    look: { shirts: [0x8bd450, 0xff5d8f], scale: 1.12 },
  },
  officer: {
    name: 'Police officer',
    massKg: 85,
    value: 15,
    walkSpeed: 2,
    runSpeed: 4.6,
    senses: { ship: 0, beam: 0, witness: 0 },
    shelterRange: 0,
    wanderRadius: 0,
    pauseSec: [0, 0],
    behaviors: ON_DUTY,
    look: { shirts: [0x2f55c8], scale: 1.08, policeCap: true },
  },
};

/** Shared by every person, whatever the archetype. */
export const NPC_BODY = {
  radius: 0.4,
  halfSegment: 0.5,
  /** Walkers are carried this far above the ground, and drop to it no faster than `stepDownSpeed`. */
  footGap: 0.02,
  stepDownSpeed: 6,
  /** How long someone lies dazed after being dropped. */
  stunSec: 1.6,
  /** Counts as landed after being this still for this long. */
  landedSpeed: 0.4,
  landedSec: 0.15,
  /** Stops dropped people from rolling away forever. */
  angularDamping: 3,
  /** Slows a tumble along the ground, so nobody rolls down a whole hill. */
  groundDrag: 12,
  groundDragHeight: 1.1,
  wanderTimeoutSec: 10,
  arriveDistance: 0.6,
  /** Room left when walking around rock formations. */
  mesaMargin: 1.5,
  /** Counts as blocked when slower than this share of the wanted speed, for this long. */
  blockedSpeedShare: 0.35,
  blockedSec: 0.2,
  detourSec: 0.6,
  detourAngle: 1.2,
} as const;

export function getArchetype(id: string): NpcArchetype {
  const a = NPC_ARCHETYPES[id];
  if (!a) throw new Error(`Unknown NPC archetype: ${id}`);
  return a;
}
