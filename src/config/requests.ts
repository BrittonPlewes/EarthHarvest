import type { SceneryKind } from './props';

/** Something extra the mothership would like. It pays credits, but a night can be passed without it. */
export interface RequestDef {
  /** Why the hive wants it, in its own voice. */
  story: string;
  /** What the hive calls it on the orders page. It doesn't use the earthlings' words. */
  wants: string;
  /** What it is in plain words, for the list during the night, such as "Cows". */
  label: string;
  /** Things to bring home, by name, or scenery to wreck. */
  want: { deliver: string } | { wreck: SceneryKind };
  count: [number, number];
  /** Credits for all of it. */
  credits: number;
  /** It is only asked for if at least this many more than needed are around. */
  spare: number;
}

/** A new request is a new entry here. One is only picked where there is enough of what it asks for. */
export const REQUESTS: readonly RequestDef[] = [
  { story: 'Their vibrations are of interest to the hive', wants: 'earthlings in flowered garments', label: 'Hippies', want: { deliver: 'Hippie' }, count: [3, 4], credits: 35, spare: 3 },
  { story: 'The hive wishes to hear the tales they tell around their small fires', wants: 'earthlings who sleep in cloth shelters', label: 'Campers', want: { deliver: 'Camper' }, count: [4, 5], credits: 35, spare: 5 },
  { story: 'Our star charts have failed. We require those who understand folded paper', wants: 'earthlings who walk for no reason', label: 'Hikers', want: { deliver: 'Hiker' }, count: [2, 2], credits: 35, spare: 1 },
  { story: 'The hive must learn to steer very large things', wants: 'keepers of the great transport machines', label: 'Truckers', want: { deliver: 'Trucker' }, count: [2, 2], credits: 45, spare: 1 },
  { story: 'The vessel lacks storage. Wooden cubes will suffice', wants: 'wooden cubes', label: 'Crates', want: { deliver: 'Crate' }, count: [4, 5], credits: 30, spare: 5 },
  { story: 'The scientists require the white fluid', wants: 'large spotted domesticated animals', label: 'Cows', want: { deliver: 'Cow' }, count: [2, 3], credits: 50, spare: 2 },
  { story: 'The vessel grows cold. We require their soft coats', wants: 'woolly domesticated animals', label: 'Sheep', want: { deliver: 'Sheep' }, count: [3, 4], credits: 40, spare: 1 },
  { story: 'The hive is curious about the shelled ones they leave behind', wants: 'small feathered domesticated animals', label: 'Chickens', want: { deliver: 'Chicken' }, count: [3, 5], credits: 45, spare: 4 },
  { story: 'Our green specimens are dying. Bring those who make things grow', wants: 'earthlings who command the soil', label: 'Farmers', want: { deliver: 'Farmer' }, count: [2, 3], credits: 50, spare: 3 },
  { story: 'The hive wishes to study how their whispers travel', wants: 'earthlings of the small settlement', label: 'Villagers', want: { deliver: 'Villager' }, count: [4, 5], credits: 45, spare: 4 },
  { story: 'Our records are in disorder. Bring those who carry flat leather boxes', wants: 'earthlings with leather cases', label: 'Commuters', want: { deliver: 'Commuter' }, count: [4, 5], credits: 55, spare: 4 },
  { story: 'We have observed their rhythmic twitching. The hive wishes to learn it', wants: 'earthlings who twitch in the dark', label: 'Night owls', want: { deliver: 'Night owl' }, count: [4, 5], credits: 50, spare: 4 },
  { story: 'The engine makes a sound it should not make. Bring those who wear hard shells on their heads', wants: 'earthlings who toil while the others sleep', label: 'Night-shift workers', want: { deliver: 'Night-shift worker' }, count: [2, 3], credits: 55, spare: 2 },
  { story: 'The blinking columns are signaling to someone. Silence them', wants: 'blinking columns', label: 'Wreck traffic lights', want: { wreck: 'trafficLight' }, count: [2, 3], credits: 40, spare: 3 },
  { story: 'The captain consumed something there. The captain is unwell. Flatten it', wants: 'the house of grease', label: 'Wreck the diner', want: { wreck: 'diner' }, count: [1, 1], credits: 60, spare: 0 },
  { story: 'It promises a ring of sweetness. It lies. Bring it down', wants: 'the false ring', label: 'Wreck the donut sign', want: { wreck: 'donutSign' }, count: [1, 1], credits: 35, spare: 0 },
  { story: 'Their cloth shelters offend our landing gear. Crush them', wants: 'cloth shelters', label: 'Wreck tents', want: { wreck: 'tent' }, count: [2, 3], credits: 35, spare: 2 },
  { story: 'The tall vessel on legs resembles our kind. It must be removed', wants: 'the tall vessel on legs', label: 'Wreck the water tower', want: { wreck: 'waterTower' }, count: [1, 1], credits: 45, spare: 0 },
  { story: 'Something in the grain towers disturbs our signals. Topple one', wants: 'a grain tower', label: 'Wreck a silo', want: { wreck: 'silo' }, count: [1, 1], credits: 45, spare: 1 },
];
