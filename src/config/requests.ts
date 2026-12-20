import type { SceneryKind } from './props';

/** Something extra the mothership would like. It pays credits, but a night can be passed without it. */
export interface RequestDef {
  /** Who asks, and why. */
  story: string;
  /** For the list on the screen, such as "Cows". */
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
  { story: 'The captain heard that hippies give off good vibes', label: 'Hippies', want: { deliver: 'Hippie' }, count: [3, 4], credits: 35, spare: 3 },
  { story: 'The crew wants to hear campfire stories', label: 'Campers', want: { deliver: 'Camper' }, count: [4, 5], credits: 35, spare: 5 },
  { story: 'Navigation is lost again. Bring people who can read a map', label: 'Hikers', want: { deliver: 'Hiker' }, count: [2, 2], credits: 35, spare: 1 },
  { story: 'We need someone who can park something big', label: 'Truckers', want: { deliver: 'Trucker' }, count: [2, 2], credits: 45, spare: 1 },
  { story: 'The ship could use some shelves', label: 'Crates', want: { deliver: 'Crate' }, count: [4, 5], credits: 30, spare: 5 },
  { story: 'The scientists ran out of milk', label: 'Cows', want: { deliver: 'Cow' }, count: [2, 3], credits: 50, spare: 2 },
  { story: 'It is cold up here. We need wool', label: 'Sheep', want: { deliver: 'Sheep' }, count: [3, 4], credits: 40, spare: 1 },
  { story: 'The cook wants fresh eggs', label: 'Chickens', want: { deliver: 'Chicken' }, count: [3, 5], credits: 45, spare: 4 },
  { story: 'Someone has to look after the plants on board', label: 'Farmers', want: { deliver: 'Farmer' }, count: [2, 3], credits: 50, spare: 3 },
  { story: 'We want to study small town gossip', label: 'Villagers', want: { deliver: 'Villager' }, count: [4, 5], credits: 45, spare: 4 },
  { story: 'Our paperwork is a mess. Bring people with briefcases', label: 'Commuters', want: { deliver: 'Commuter' }, count: [4, 5], credits: 55, spare: 4 },
  { story: 'The crew throws a party, and nobody can dance', label: 'Night owls', want: { deliver: 'Night owl' }, count: [4, 5], credits: 50, spare: 4 },
  { story: 'The engine rattles. Someone must know how to fix it', label: 'Night-shift workers', want: { deliver: 'Night-shift worker' }, count: [2, 3], credits: 55, spare: 2 },
  { story: 'All that blinking makes us nervous', label: 'Wreck traffic lights', want: { wreck: 'trafficLight' }, count: [2, 3], credits: 40, spare: 3 },
  { story: 'That diner gave the captain a stomach ache. Flatten it', label: 'Wreck the diner', want: { wreck: 'diner' }, count: [1, 1], credits: 60, spare: 0 },
  { story: 'The donut sign is a lie. Nobody got a donut. Knock it down', label: 'Wreck the donut sign', want: { wreck: 'donutSign' }, count: [1, 1], credits: 35, spare: 0 },
  { story: 'Our landing gear is allergic to tents', label: 'Wreck tents', want: { wreck: 'tent' }, count: [2, 3], credits: 35, spare: 2 },
  { story: 'The water tower looks like one of ours. Remove it', label: 'Wreck the water tower', want: { wreck: 'waterTower' }, count: [1, 1], credits: 45, spare: 0 },
  { story: 'Something in those silos jams our radio', label: 'Wreck a silo', want: { wreck: 'silo' }, count: [1, 1], credits: 45, spare: 1 },
];
