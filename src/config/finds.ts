/** One-of-a-kind things. Each is found once, and makes one extra available in the workshop. Ids are stored in saves. */
export const FINDS = {
  meteorite: { name: 'Meteorite', hint: 'On some nights, something falls from the sky.' },
  cube: { name: 'Humming cube', hint: 'Farmers keep odd things hidden in their barns.' },
  orb: { name: 'Whispering orb', hint: 'Farmers keep odd things hidden in their barns.' },
  idol: { name: 'Little green idol', hint: 'Farmers keep odd things hidden in their barns.' },
} as const;
export type FindId = keyof typeof FINDS;
export const FIND_IDS = Object.keys(FINDS) as FindId[];

/** Those that are hidden in buildings. */
export const ARTIFACTS: readonly Exclude<FindId, 'meteorite'>[] = ['cube', 'orb', 'idol'];

/** How a hidden artifact comes flying out of the wreck: from this far in front of the door, and this high up. */
export const REVEAL = { clearance: 1, height: 1.5, out: 3.5, up: 6 } as const;

/** A fresh meteorite glows, which makes it dangerous to hover there. */
export const METEORITE_LIGHT = { reach: 13, exposes: 0.35 } as const;
/** Nothing grows this close to where it fell. */
export const CRATER_RADIUS = 4.2;
