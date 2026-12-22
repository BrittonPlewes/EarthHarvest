import type { GunDef } from '../pursuers';
import { ANIMALS, MOUNTS, type SpeciesId } from './animals';
import type { AwarenessLevel } from '../../systems/npc/awareness';
import type { BehaviorId } from '../../systems/npc/behaviors';
import type { StimulusId } from '../../systems/npc/stimuli';

export type Headwear = 'policeCap' | 'truckerCap' | 'huntingCap' | 'headband' | 'sunHat' | 'shades' | 'hardHat' | 'beanie' | 'cowboyHat';
export type HairStyle = 'short' | 'ponytail' | 'long' | 'beard';
/** Worn on the body, or held in the right hand. */
export type Gear = 'backpack' | 'dutyBelt' | 'vest' | 'pistol' | 'rifle' | 'shotgun' | 'flashlight' | 'camera' | 'suit' | 'briefcase' | 'megaphone' | 'raygun' | 'breastplate';

/** Colors that people are born with. Each person gets one of each. */
export const SKIN_TONES = [0xf6cba6, 0xeab68c, 0xd09a6c, 0xa8714a, 0x7d4f34] as const;
export const HAIR_COLORS = [0x3a2620, 0x5a3825, 0x8a5a30, 0xc99548, 0x1f1a20, 0x9a4a28] as const;

/**
 * A kind of person or animal, described entirely as data.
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
  /** How strongly each stimulus, and the worry of people around them, affects them. 1 = average. */
  senses: Record<StimulusId | 'crowd', number>;
  /** Seconds they need to call the authorities, if not the usual time. */
  callSec?: number;
  /**
   * Keeps watch with a flashlight: sees the ship from this much further away in the direction they face.
   * Once they suspect something, they hold the light on it, which makes it easier for everybody to see.
   */
  watch?: { extraReach: number; angle: number };
  /** For those who stand their ground. */
  gun?: GunDef & {
    /** Pellets per shot. `damage` is for each of them. */
    pellets: number;
    /** From taking aim to the first shot. */
    aimSec: number;
    /** They only chase the ship while it is this close to their home. */
    guardRadius: number;
  };
  /** Knows that clouds don't hover: sees through a disguise from nearby (`seeThrough` in `disguises.ts`). */
  skeptic?: boolean;
  /** Delighted by the ship: shows a heart over their head instead of ? and ?!, until they really panic. */
  charmed?: boolean;
  /** Films the ship from within this range. After this long there is enough on tape to send to the police. */
  camera?: { range: number; needSec: number; restSec: number };
  /** How fast they turn around, in radians per second. Instantly, if not given. */
  turnRate?: number;
  /** One of the hive's own, on board the mothership: big eyes, no hair, and no fear. */
  hive?: { skins: readonly number[] };
  /** Set for animals. */
  species?: SpeciesId;
  /** An animal with somebody on its back. They come along when it is lifted. */
  rider?: boolean;
  /** Kicks and bucks as it goes, like a rodeo bull. */
  bucks?: boolean;
  /** For those on four legs (or very short ones): a body that lies flat instead of standing up. */
  body?: { radius: number; halfSegment: number };
  /** How far they will run to reach a shelter. */
  shelterRange: number;
  /** What they do at each awareness level. The first behavior that applies wins. */
  behaviors: Record<AwarenessLevel, readonly BehaviorId[]>;
  look: {
    shirts: readonly number[];
    pants: readonly number[];
    scale: number;
    /** How wide they are. 1 = average. */
    build: number;
    /** Each person has one of these. A style can combine several parts. */
    hair: readonly (readonly HairStyle[])[];
    headwear?: Headwear;
    gear?: readonly Gear[];
    /** Carries a sign held up high, one of `PROTEST.signs`. */
    sign?: boolean;
  };
}

/** Ordinary people: look, worry, back off, then run for cover. */
const CIVILIAN: NpcArchetype['behaviors'] = {
  relaxed: ['wander'],
  curious: ['glance', 'wander'],
  suspicious: ['stare'],
  alarmed: ['retreat', 'stare'],
  aware: ['hideInShelter', 'fleeShip'],
};

/** Free spirits: they think the lights are lovely, until they don't. */
const MELLOW: NpcArchetype['behaviors'] = {
  relaxed: ['dance', 'wander'],
  curious: ['greet', 'dance', 'wander'],
  suspicious: ['greet', 'stare'],
  alarmed: ['stare'],
  aware: ['hideInShelter', 'fleeShip'],
};

/** Out of it: a ship overhead is just part of the show. They wave and keep dancing, and only a real scare sends them running. */
const PARTY: NpcArchetype['behaviors'] = {
  relaxed: ['dance', 'wander'],
  curious: ['greet', 'dance', 'wander'],
  suspicious: ['greet', 'dance'],
  alarmed: ['stare'],
  aware: ['hideInShelter', 'fleeShip'],
};

/** In a march: they keep walking to the stage, and there they face it and listen, until they see what they came to protest about. */
const MARCHING: NpcArchetype['behaviors'] = {
  relaxed: ['patrol', 'rally', 'wander'],
  curious: ['glance', 'patrol', 'rally', 'wander'],
  suspicious: ['stare'],
  alarmed: ['retreat', 'stare'],
  aware: ['hideInShelter', 'fleeShip'],
};

/** In the stands: they cheer the riders until something stranger catches their eye. */
const CHEERING: NpcArchetype['behaviors'] = {
  relaxed: ['dance', 'wander'],
  curious: ['glance', 'wander'],
  suspicious: ['stare'],
  alarmed: ['retreat', 'stare'],
  aware: ['hideInShelter', 'fleeShip'],
};

/** On the lookout: they walk their rounds, and take cover only when it gets serious. */
const WATCHFUL: NpcArchetype['behaviors'] = {
  relaxed: ['patrol', 'wander'],
  curious: ['glance', 'patrol', 'wander'],
  suspicious: ['stare'],
  alarmed: ['retreat', 'stare'],
  aware: ['hideInShelter', 'fleeShip'],
};

/** This is their land, and they'll defend it. Aiming comes first, as a warning. */
const ARMED: NpcArchetype['behaviors'] = {
  relaxed: ['patrol', 'wander'],
  curious: ['glance', 'patrol', 'wander'],
  suspicious: ['stare'],
  alarmed: ['takeAim', 'stare'],
  aware: ['defend', 'stare'],
};

/** They have waited for this all their lives: they walk up to anything strange, and get it on tape. */
const SEEKING: NpcArchetype['behaviors'] = {
  relaxed: ['investigate', 'wander'],
  curious: ['investigate', 'wander'],
  suspicious: ['film', 'investigate', 'stare'],
  alarmed: ['film', 'investigate', 'stare'],
  aware: ['film', 'investigate', 'stare'],
};

/** Trained people who do as they are told, however frightening things get. */
const ON_DUTY: NpcArchetype['behaviors'] = {
  relaxed: ['followOrders'],
  curious: ['followOrders'],
  suspicious: ['followOrders'],
  alarmed: ['followOrders'],
  aware: ['followOrders'],
};

/** The hive's own, who do what `npc.guard` says: bow, take aim, or shoot. */
const LOYAL: NpcArchetype['behaviors'] = {
  relaxed: ['honor'],
  curious: ['honor'],
  suspicious: ['present'],
  alarmed: ['present'],
  aware: ['assail'],
};

export const NPC_ARCHETYPES: Readonly<Record<string, NpcArchetype>> = {
  // On board the mothership, until it is no more.
  drone: {
    name: 'Drone',
    massKg: 90,
    value: 0,
    walkSpeed: 2,
    runSpeed: 4.6,
    senses: { ship: 0, beam: 0, witness: 0, crash: 0, crowd: 0 },
    shelterRange: 0,
    wanderRadius: 0,
    pauseSec: [1, 2],
    hive: { skins: [0x86e06c, 0x9be37a, 0x6fd08a] },
    gun: { range: 19, everySec: 3.2, damage: 4, bulletSpeed: 27, spread: 2.2, lead: 0.4, pellets: 1, aimSec: 0, guardRadius: 0, ray: true },
    behaviors: LOYAL,
    look: { shirts: [0x8d7bff, 0x6c5fc7, 0xa9b2dc], pants: [0x4b4370, 0x3a4064], scale: 0.95, build: 0.72, hair: [[]], gear: ['raygun'] },
  },
  // Came to bow and to watch. Nobody gave them a gun, and nobody told them about the plan either.
  acolyte: {
    name: 'Acolyte',
    massKg: 60,
    value: 0,
    walkSpeed: 2,
    runSpeed: 4.4,
    senses: { ship: 0, beam: 0, witness: 0, crash: 0, crowd: 0 },
    shelterRange: 0,
    wanderRadius: 0,
    pauseSec: [1, 2],
    hive: { skins: [0x86e06c, 0x9be37a, 0x6fd08a, 0x7fd6b0] },
    behaviors: { ...LOYAL, suspicious: ['stare'], alarmed: ['stare'], aware: ['scatter'] },
    look: { shirts: [0xf0e6ff, 0xd9c8ff, 0xffe9b8], pants: [0xb9a6e8, 0xd9c8ff], scale: 0.88, build: 0.7, hair: [[]] },
  },
  enforcer: {
    name: 'Enforcer',
    massKg: 160,
    value: 0,
    walkSpeed: 1.6,
    runSpeed: 3.6,
    senses: { ship: 0, beam: 0, witness: 0, crash: 0, crowd: 0 },
    shelterRange: 0,
    wanderRadius: 0,
    pauseSec: [1, 2],
    hive: { skins: [0xb7a8e8, 0xa392dc] },
    gun: { range: 23, everySec: 3.4, damage: 6, bulletSpeed: 32, spread: 1.7, lead: 0.6, pellets: 1, aimSec: 0, guardRadius: 0, ray: true },
    behaviors: LOYAL,
    look: { shirts: [0x2a2f4e], pants: [0x20243c], scale: 1.35, build: 1, hair: [[]], gear: ['raygun', 'breastplate'] },
  },
  camper: {
    name: 'Camper',
    massKg: 70,
    value: 10,
    walkSpeed: 1.6,
    runSpeed: 4.2,
    senses: { ship: 0.8, beam: 0.8, witness: 1, crash: 1, crowd: 1 },
    shelterRange: 35,
    wanderRadius: 8,
    pauseSec: [1, 4],
    behaviors: CIVILIAN,
    look: { shirts: [0xff7a59, 0x4ecdc4, 0xffd166, 0xc792ea], pants: [0x3d5a94, 0x6a7a4a, 0x8a6a4a], scale: 1, build: 1, hair: [['short'], ['ponytail'], ['long']] },
  },
  hiker: {
    name: 'Hiker',
    massKg: 80,
    value: 12,
    walkSpeed: 2.6,
    runSpeed: 5.5,
    senses: { ship: 1.2, beam: 1, witness: 1, crash: 1, crowd: 1 },
    shelterRange: 30,
    wanderRadius: 22,
    pauseSec: [0.2, 1.5],
    behaviors: CIVILIAN,
    look: { shirts: [0x8bd450, 0xff5d8f], pants: [0xa08a5a, 0x5f6a4a], scale: 1.12, build: 0.95, hair: [['short'], ['ponytail']], headwear: 'sunHat', gear: ['backpack'] },
  },
  hippie: {
    name: 'Hippie',
    massKg: 65,
    value: 7,
    walkSpeed: 1.3,
    runSpeed: 3.6,
    senses: { ship: 0.25, beam: 0.2, witness: 0.5, crash: 0.6, crowd: 0.3 },
    shelterRange: 30,
    wanderRadius: 7,
    pauseSec: [4, 10],
    behaviors: MELLOW,
    look: { shirts: [0xff5fa2, 0xffa52e, 0x9b6bff, 0x35c9b5, 0xf4e04d], pants: [0x4a6fb0, 0xc77f4a, 0x7a5aa0], scale: 1.02, build: 0.9, hair: [['long'], ['long', 'beard']], headwear: 'headband' },
  },
  // Marching against abductions, with a sign held high. Angry, but not brave.
  protester: {
    name: 'Protester',
    massKg: 72,
    value: 14,
    walkSpeed: 0.95,
    runSpeed: 4.4,
    senses: { ship: 0.9, beam: 1.1, witness: 1.2, crash: 1, crowd: 1.4 },
    shelterRange: 40,
    wanderRadius: 1.2,
    pauseSec: [3, 9],
    behaviors: MARCHING,
    look: {
      shirts: [0xe04848, 0x3f6fb5, 0xf2d06b, 0x5fbf7a, 0x9b6bd0, 0xf4efe6, 0xff8f3c, 0x3a3f52],
      pants: [0x2c3040, 0x4a5f8f, 0x5a4a44, 0x6a6a72],
      scale: 1,
      build: 1,
      hair: [['short'], ['ponytail'], ['long'], ['short', 'beard'], ['long', 'beard']],
      sign: true,
    },
  },
  // On the stage with a megaphone, leading the chants.
  organizer: {
    name: 'Organizer',
    massKg: 78,
    value: 25,
    walkSpeed: 1.4,
    runSpeed: 4.2,
    senses: { ship: 0.6, beam: 1, witness: 1, crash: 1, crowd: 0.8 },
    shelterRange: 40,
    wanderRadius: 0.5,
    pauseSec: [4, 10],
    behaviors: { relaxed: ['rally', 'wander'], curious: ['rally', 'wander'], suspicious: ['stare'], alarmed: ['stare'], aware: ['hideInShelter', 'fleeShip'] },
    look: { shirts: [0xd8231f], pants: [0x2c3040], scale: 1.05, build: 1.05, hair: [['short', 'beard'], ['long']], headwear: 'beanie', gear: ['megaphone'] },
  },
  // Out for the rodeo: cheering in the stands and standing about in the ring.
  rodeoFan: {
    name: 'Rodeo fan',
    massKg: 80,
    value: 11,
    walkSpeed: 1.6,
    runSpeed: 4.2,
    senses: { ship: 0.9, beam: 1, witness: 1.1, crash: 1, crowd: 1.3 },
    shelterRange: 40,
    wanderRadius: 3,
    pauseSec: [4, 12],
    behaviors: CHEERING,
    look: {
      shirts: [0xc8443a, 0x3f6fb5, 0xf4efe6, 0xd9a23c, 0x8a5aa0, 0x5f8f4a],
      pants: [0x35507f, 0x4a5f8f, 0x6a4a3a],
      scale: 1.05,
      build: 1.1,
      hair: [['short'], ['ponytail'], ['long'], ['short', 'beard']],
      headwear: 'cowboyHat',
    },
  },
  // At the festival, and well past caring.
  reveler: {
    name: 'Reveler',
    massKg: 62,
    value: 7,
    walkSpeed: 1.2,
    runSpeed: 3.4,
    senses: { ship: 0.1, beam: 0.1, witness: 0.25, crash: 0.45, crowd: 0.15 },
    shelterRange: 25,
    wanderRadius: 5,
    pauseSec: [8, 18],
    behaviors: PARTY,
    charmed: true,
    look: {
      shirts: [0xff4fd8, 0x4fd8ff, 0xfff04f, 0x6bff9b, 0xff8a3c, 0xf6f0ff],
      pants: [0x2a2340, 0xc77f4a, 0xd8d0e8, 0x7a5aa0],
      scale: 1,
      build: 0.88,
      hair: [['long'], ['ponytail'], ['short'], ['long', 'beard']],
      headwear: 'shades',
    },
  },
  trucker: {
    name: 'Trucker',
    massKg: 110,
    value: 16,
    walkSpeed: 1.8,
    runSpeed: 3.8,
    senses: { ship: 1.1, beam: 1, witness: 1.3, crash: 1, crowd: 1 },
    callSec: 3, // a radio is quicker than a phone
    shelterRange: 40,
    wanderRadius: 7,
    pauseSec: [2, 5],
    behaviors: CIVILIAN,
    look: { shirts: [0xb8433a, 0x5b7f4a, 0x8a6a4a], pants: [0x33466e, 0x4a4a55], scale: 1.15, build: 1.28, hair: [['short', 'beard'], ['short']], headwear: 'truckerCap' },
  },
  // Always on guard: they know their land, and something has been at the cattle.
  farmer: {
    name: 'Farmer',
    massKg: 85,
    value: 14,
    walkSpeed: 1.6,
    runSpeed: 4.2,
    senses: { ship: 1.5, beam: 1.4, witness: 1.2, crash: 1.2, crowd: 1 },
    shelterRange: 45,
    wanderRadius: 9,
    pauseSec: [2, 5],
    watch: { extraReach: 10, angle: 0.6 },
    turnRate: 5,
    behaviors: WATCHFUL,
    look: { shirts: [0xc8443a, 0x3f6fb5, 0x5f8f4a, 0xd9a23c], pants: [0x35507f, 0x4a5f8f], scale: 1.08, build: 1.12, hair: [['short'], ['short', 'beard'], ['ponytail']], headwear: 'sunHat', gear: ['flashlight'] },
  },
  armedFarmer: {
    name: 'Armed farmer',
    massKg: 95,
    value: 20,
    walkSpeed: 1.6,
    runSpeed: 4,
    senses: { ship: 1.6, beam: 1.6, witness: 1.6, crash: 1.4, crowd: 1.4 },
    shelterRange: 0,
    wanderRadius: 10,
    pauseSec: [1.5, 4],
    turnRate: 5,
    // A cloud of pellets: every shot is likely to hit a ship that stays put, but each pellet only scratches it.
    gun: { range: 17, everySec: 3, damage: 1.5, bulletSpeed: 30, spread: 3, lead: 0.4, pellets: 5, aimSec: 1.2, guardRadius: 32 },
    skeptic: true,
    behaviors: ARMED,
    look: { shirts: [0x7a3b34, 0x4a5f3a, 0x5a4a3a], pants: [0x35507f, 0x4a4a55], scale: 1.14, build: 1.2, hair: [['short', 'beard']], headwear: 'huntingCap', gear: ['shotgun'] },
  },
  townsperson: {
    name: 'Villager',
    massKg: 70,
    value: 10,
    walkSpeed: 1.7,
    runSpeed: 4.3,
    senses: { ship: 1, beam: 1, witness: 1.1, crash: 1, crowd: 1.3 },
    shelterRange: 35,
    wanderRadius: 12,
    pauseSec: [1, 5],
    behaviors: CIVILIAN,
    look: { shirts: [0x6f9fd8, 0xe88fa0, 0xf2d06b, 0x8fc4a0, 0xb48fd8, 0xf4efe6], pants: [0x3d4a6a, 0x7a5f4a, 0x5a5a66, 0x8a4a5a], scale: 1, build: 1, hair: [['short'], ['ponytail'], ['long'], ['short', 'beard']] },
  },
  // Off to the last train, with other things on their mind.
  commuter: {
    name: 'Commuter',
    massKg: 75,
    value: 15,
    walkSpeed: 2.2,
    runSpeed: 4.4,
    senses: { ship: 0.8, beam: 1, witness: 1.1, crash: 1, crowd: 1.3 },
    shelterRange: 35,
    wanderRadius: 12,
    pauseSec: [0, 0.8],
    behaviors: WATCHFUL,
    look: { shirts: [0x3a4258, 0x5a4a44, 0x2f4f4a, 0x6b6470], pants: [0x2c3040, 0x3a3434, 0x4a4a55], scale: 1.04, build: 1, hair: [['short'], ['ponytail'], ['short', 'beard'], ['long']], gear: ['briefcase'] },
  },
  // Out for the evening. The lights are part of the fun, at first.
  nightOwl: {
    name: 'Night owl',
    massKg: 65,
    value: 14,
    walkSpeed: 1.6,
    runSpeed: 4.1,
    senses: { ship: 0.6, beam: 0.8, witness: 1, crash: 1, crowd: 1.2 },
    shelterRange: 35,
    wanderRadius: 8,
    pauseSec: [0.5, 3],
    behaviors: { ...WATCHFUL, curious: ['greet', 'patrol', 'wander'], suspicious: ['greet', 'stare'] },
    look: { shirts: [0xff4f9a, 0x36d6e0, 0xffd23c, 0x9b5bff, 0xff7a3c, 0x5fe08a], pants: [0x2a2438, 0x3f3f78, 0x6a2f5a], scale: 1, build: 0.94, hair: [['long'], ['short'], ['ponytail']] },
  },
  nightWorker: {
    name: 'Night-shift worker',
    massKg: 90,
    value: 18,
    walkSpeed: 1.8,
    runSpeed: 4,
    senses: { ship: 1.1, beam: 1.1, witness: 1.1, crash: 0.7, crowd: 1 },
    shelterRange: 40,
    wanderRadius: 6,
    pauseSec: [1, 4],
    behaviors: WATCHFUL,
    look: { shirts: [0x4a5f8f, 0x6a5a4a, 0x4f6a5a], pants: [0x33466e, 0x4a4a55], scale: 1.1, build: 1.15, hair: [['short'], ['short', 'beard'], ['ponytail']], headwear: 'hardHat', gear: ['vest'] },
  },
  // Walks around a building with a flashlight, like a farmer around the yard.
  watchman: {
    name: 'Watchman',
    massKg: 90,
    value: 16,
    walkSpeed: 1.5,
    runSpeed: 4,
    senses: { ship: 1.4, beam: 1.4, witness: 1.3, crash: 1.3, crowd: 1 },
    callSec: 4,
    shelterRange: 45,
    wanderRadius: 8,
    pauseSec: [1, 3],
    watch: { extraReach: 9, angle: 0.6 },
    turnRate: 5,
    behaviors: WATCHFUL,
    look: { shirts: [0x4d5a78], pants: [0x23283a], scale: 1.08, build: 1.15, hair: [['short'], ['short', 'beard']], headwear: 'policeCap', gear: ['dutyBelt', 'flashlight'] },
  },
  // A UFO hunter with followers: what they film is online in no time.
  blogger: {
    name: 'Conspiracy blogger',
    massKg: 70,
    value: 25,
    walkSpeed: 2.1,
    runSpeed: 4.6,
    senses: { ship: 1.6, beam: 1.6, witness: 1, crash: 1, crowd: 0.6 },
    shelterRange: 0,
    wanderRadius: 30,
    pauseSec: [1, 3],
    skeptic: true,
    camera: { range: 20, needSec: 6, restSec: 25 },
    behaviors: SEEKING,
    look: { shirts: [0x2f3a2f, 0x3a2f4a, 0x4a3a2a], pants: [0x2a2a34, 0x3d4a6a], scale: 1.04, build: 0.95, hair: [['long'], ['short', 'beard'], ['short']], headwear: 'beanie', gear: ['camera', 'backpack'] },
  },
  // Not afraid of the ship at all, which makes them easy to catch, but they are the ones a disguise has to fear.
  ufoHunter: {
    name: 'UFO hunter',
    massKg: 75,
    value: 25,
    walkSpeed: 2.2,
    runSpeed: 4.6,
    senses: { ship: 1.8, beam: 1.6, witness: 1, crash: 1, crowd: 0.6 },
    shelterRange: 0,
    wanderRadius: 40,
    pauseSec: [1, 3],
    skeptic: true,
    camera: { range: 22, needSec: 7, restSec: 25 },
    behaviors: SEEKING,
    look: { shirts: [0xc9a46a, 0x3f4a5f], pants: [0x2f3446, 0x4a4038], scale: 1.1, build: 0.98, hair: [['short'], ['long'], ['ponytail']], gear: ['camera', 'backpack'] },
  },
  // Truckers who picked up their guns. Same build, so one can turn into the other.
  militia: {
    name: 'Militia trucker',
    massKg: 110,
    value: 18,
    walkSpeed: 2,
    runSpeed: 4.4,
    senses: { ship: 0, beam: 0, witness: 0, crash: 0, crowd: 0 },
    shelterRange: 0,
    wanderRadius: 0,
    pauseSec: [0, 0],
    behaviors: ON_DUTY,
    look: { shirts: [0xb8433a, 0x5b7f4a, 0x8a6a4a], pants: [0x33466e, 0x4a4a55], scale: 1.15, build: 1.28, hair: [['short', 'beard'], ['short']], headwear: 'huntingCap', gear: ['vest', 'rifle'] },
  },
  farmMilitia: {
    name: 'Militia farmer',
    massKg: 95,
    value: 18,
    walkSpeed: 2,
    runSpeed: 4.4,
    senses: { ship: 0, beam: 0, witness: 0, crash: 0, crowd: 0 },
    shelterRange: 0,
    wanderRadius: 0,
    pauseSec: [0, 0],
    behaviors: ON_DUTY,
    look: { shirts: [0xc8443a, 0x3f6fb5, 0x5f8f4a], pants: [0x35507f, 0x4a5f8f], scale: 1.1, build: 1.15, hair: [['short'], ['short', 'beard'], ['ponytail']], headwear: 'sunHat', gear: ['vest', 'rifle'] },
  },
  agent: {
    name: 'FBI agent',
    massKg: 80,
    value: 25,
    walkSpeed: 2.2,
    runSpeed: 5.2,
    senses: { ship: 0, beam: 0, witness: 0, crash: 0, crowd: 0 },
    shelterRange: 0,
    wanderRadius: 0,
    pauseSec: [0, 0],
    skeptic: true,
    behaviors: ON_DUTY,
    look: { shirts: [0x2c3040], pants: [0x262a38], scale: 1.12, build: 1, hair: [['short'], ['ponytail']], headwear: 'shades', gear: ['suit', 'pistol'] },
  },
  officer: {
    name: 'Police officer',
    massKg: 85,
    value: 15,
    walkSpeed: 2,
    runSpeed: 4.6,
    senses: { ship: 0, beam: 0, witness: 0, crash: 0, crowd: 0 },
    shelterRange: 0,
    wanderRadius: 0,
    pauseSec: [0, 0],
    behaviors: ON_DUTY,
    look: { shirts: [0x3f66c8], pants: [0x1c2748], scale: 1.08, build: 1.05, hair: [['short'], ['ponytail']], headwear: 'policeCap', gear: ['dutyBelt', 'pistol'] },
  },
  ...ANIMALS,
  ...MOUNTS,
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
  landedSpeed: 0.7,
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

/** The size of a person or animal. `stand` is how high its middle is when it is on its feet. */
export function bodyOf({ body, look }: NpcArchetype): { radius: number; halfSegment: number; flat: boolean; stand: number } {
  const radius = (body ?? NPC_BODY).radius * look.scale;
  const halfSegment = (body ?? NPC_BODY).halfSegment * look.scale;
  return { radius, halfSegment, flat: body !== undefined, stand: body ? radius : radius + halfSegment };
}

export function getArchetype(id: string): NpcArchetype {
  const a = NPC_ARCHETYPES[id];
  if (!a) throw new Error(`Unknown NPC archetype: ${id}`);
  return a;
}
