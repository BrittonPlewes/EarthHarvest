import type { NpcArchetype } from '.';

export type SpeciesId = 'cow' | 'sheep' | 'pig' | 'chicken';

/** Animals graze, get nervous and bolt. They don't hide, and they can't use a phone. */
const ANIMAL: NpcArchetype['behaviors'] = {
  relaxed: ['graze'],
  curious: ['glance', 'graze'],
  suspicious: ['stare'],
  alarmed: ['retreat', 'stare'],
  aware: ['fleeShip'],
};

type AnimalStats = Pick<NpcArchetype, 'name' | 'massKg' | 'value' | 'walkSpeed' | 'runSpeed' | 'senses' | 'wanderRadius' | 'pauseSec' | 'turnRate'> & {
  species: SpeciesId;
  /** Half its height, and half of how much longer than tall it is. */
  radius: number;
  halfSegment: number;
  coats: readonly number[];
};

const animal = ({ coats, radius, halfSegment, ...stats }: AnimalStats): NpcArchetype => ({
  ...stats,
  body: { radius, halfSegment },
  shelterRange: 0,
  behaviors: ANIMAL,
  // Only the coat, which is picked like a shirt, matters here.
  look: { shirts: coats, pants: [0xffffff], scale: 1, build: 1, hair: [[]] },
});

/**
 * Livestock. Heavy animals are worth a lot, but fill the hold and rise slowly.
 * Their fear spreads to people nearby, so a spooked herd wakes up the farm.
 */
export const ANIMALS: Readonly<Record<SpeciesId, NpcArchetype>> = {
  cow: animal({
    species: 'cow', name: 'Cow', massKg: 280, value: 35, walkSpeed: 0.8, runSpeed: 4, turnRate: 2,
    senses: { ship: 0.45, beam: 0.6, witness: 1, crash: 1.2, crowd: 0.8 },
    wanderRadius: 8, pauseSec: [5, 14], radius: 0.75, halfSegment: 0.5, coats: [0xffffff, 0xffffff, 0xe0a878, 0xc98a5c],
  }),
  sheep: animal({
    species: 'sheep', name: 'Sheep', massKg: 60, value: 8, walkSpeed: 0.9, runSpeed: 4.6, turnRate: 3,
    senses: { ship: 0.9, beam: 1, witness: 1.4, crash: 1.4, crowd: 1.8 }, // where one goes, all go
    wanderRadius: 7, pauseSec: [3, 9], radius: 0.5, halfSegment: 0.2, coats: [0xffffff, 0xfff4e0, 0xfff4e0, 0x8f8078],
  }),
  pig: animal({
    species: 'pig', name: 'Pig', massKg: 110, value: 15, walkSpeed: 0.9, runSpeed: 4.2, turnRate: 3,
    senses: { ship: 0.6, beam: 0.8, witness: 1, crash: 1.2, crowd: 0.8 },
    wanderRadius: 6, pauseSec: [2, 8], radius: 0.45, halfSegment: 0.25, coats: [0xffffff, 0xfff2ee, 0xf2dcd4],
  }),
  chicken: animal({
    species: 'chicken', name: 'Chicken', massKg: 4, value: 2, walkSpeed: 1.1, runSpeed: 4.8, turnRate: 8,
    senses: { ship: 1.2, beam: 1.4, witness: 1.4, crash: 1.6, crowd: 1 },
    wanderRadius: 7, pauseSec: [0.5, 3], radius: 0.36, halfSegment: 0.02, coats: [0xffffff, 0xd98f55, 0xffd9a0],
  }),
};
