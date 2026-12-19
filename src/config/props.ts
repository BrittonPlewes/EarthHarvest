/** Loose objects the beam can pick up. `value` counts toward the quota. */
export interface PropDef {
  name: string;
  massKg: number;
  value: number;
  /** Half the width, height and depth of the box. */
  half: number;
}

export const PROPS = {
  crate: { name: 'Crate', massKg: 60, value: 4, half: 0.65 },
  cargoBox: { name: 'Cargo box', massKg: 160, value: 12, half: 1.05 },
} as const satisfies Record<string, PropDef>;

export type PropId = keyof typeof PROPS;

export type ObstacleShape =
  | { radius: number; halfHeight: number }
  | { halfWidth: number; halfHeight: number; halfLength: number };

/** Collision size of each piece of anchored scenery, at scale 1. */
export const OBSTACLES = {
  cactus: { radius: 0.45, halfHeight: 1.4 },
  rock: { radius: 0.95, halfHeight: 0.5 },
  tent: { radius: 1.8, halfHeight: 1 },
  campfire: { radius: 0.7, halfHeight: 0.2 },
  camperVan: { halfWidth: 1.15, halfHeight: 1.2, halfLength: 2.4 },
} as const satisfies Record<string, ObstacleShape>;

export type SceneryKind = keyof typeof OBSTACLES;

/** Scenery people can hide in. */
export const SHELTERS: Partial<Record<SceneryKind, { name: string; capacity: number; enterRadius: number }>> = {
  tent: { name: 'tent', capacity: 1, enterRadius: 2.7 },
  camperVan: { name: 'camper van', capacity: 3, enterRadius: 3.2 },
};
