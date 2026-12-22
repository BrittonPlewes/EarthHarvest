/** The shape of the land. */
export const TERRAIN = {
  /** Size of one ground tile, in meters. */
  cell: 2.5,
  /** Ground generated beyond the playable area, so the camera never sees the end of it. */
  margin: 90,
  /** Hills: total height, and the distance from one to the next. */
  hills: { height: 15, spacing: 58 },
  bumps: { height: 1.6, spacing: 21 },
  /** Camps and the mothership sit on level ground, blending into the hills over this distance. */
  flatBlend: 16,
} as const;

/** The lie of the land in a level. */
export interface LandForm {
  hills: { height: number; spacing: number };
  bumps: { height: number; spacing: number };
  /** The ground climbs this much beyond the edge of the playable area, over this distance. Not where the road leaves. */
  rise?: { height: number; over: number; roadGap: number };
}
export const DESERT_LAND: LandForm = { hills: TERRAIN.hills, bumps: TERRAIN.bumps };
/** Long, soft hills that close in around the valley. */
export const VALLEY_LAND: LandForm = {
  hills: { height: 13, spacing: 74 },
  bumps: { height: 0.9, spacing: 26 },
  rise: { height: 17, over: 48, roadGap: 34 },
};
/** Nearly flat, as cities are. */
export const CITY_LAND: LandForm = { hills: { height: 2.6, spacing: 120 }, bumps: { height: 0, spacing: 26 } };

/** The floor of the mothership: perfectly level. */
export const DECK_LAND: LandForm = { hills: { height: 0, spacing: 120 }, bumps: { height: 0, spacing: 26 } };

/** How one piece of rock is shaped. Shares are of the radius, which is the widest reach of the foot. */
export interface RockForm {
  /** Width across, as a share of the length. */
  width: [number, number];
  /** How much the outline bulges in and out. */
  bulge: number;
  /** Width of the slope of rubble at the foot, and how steep it is. Too steep for anything to come to rest on it. */
  scree: [number, number];
  steepness: number;
  /** How much the cliffs lean inward up to the top. */
  lean: [number, number];
  /** Chance that it steps in to a narrower cliff higher up, and by how much. */
  shoulder: number;
  inset: [number, number];
}

export const ROCK_FORMS = {
  /** Low enough to fly over, with a flat top that things can land on. */
  low: { width: [0.68, 1], bulge: 0.16, scree: [0.14, 0.24], steepness: 1.2, lean: [0.04, 0.09], shoulder: 0, inset: [0, 0] },
  /** Sheer cliffs on a wide skirt of rubble, with a broken top. */
  butte: { width: [0.6, 0.92], bulge: 0.14, scree: [0.3, 0.42], steepness: 0.95, lean: [0.03, 0.07], shoulder: 0.5, inset: [0.1, 0.16] },
  /** A thin needle. */
  spire: { width: [0.72, 1], bulge: 0.14, scree: [0.34, 0.46], steepness: 1.2, lean: [0.12, 0.2], shoulder: 0.5, inset: [0.06, 0.12] },
  /** Cliffs at the edge of the map must stay wide, to leave no gaps. */
  rim: { width: [0.88, 1], bulge: 0.06, scree: [0.2, 0.3], steepness: 1.1, lean: [0.04, 0.09], shoulder: 0.5, inset: [0.1, 0.18] },
} as const satisfies Record<string, RockForm>;
export type RockFormId = keyof typeof ROCK_FORMS;

export const MESA = {
  /** Directions in which the shape is worked out, and how many of those physics uses. */
  directions: 64,
  solidSides: 32,
  /** How far the foot reaches below ground, so no gap shows on slopes. */
  sunk: 6,
  /** Where the step inward starts, as a share of the height. */
  shoulderAt: [0.5, 0.7],
} as const;

/** One rock of a formation: how far along its length it stands, and its size, all as shares of the whole. */
export interface FormationPart {
  form: RockFormId;
  along: number;
  radius: number;
  height: number;
}

/** What can stand at a spot: a single rock or a group. Arches are built differently, see ARCH. */
export const FORMATIONS = {
  low: [{ form: 'low', along: 0, radius: 1, height: 1 }],
  butte: [{ form: 'butte', along: 0, radius: 1, height: 1 }],
  spire: [{ form: 'spire', along: 0, radius: 1, height: 1 }],
  /** A butte with a thumb. */
  mitten: [
    { form: 'butte', along: -0.28, radius: 0.72, height: 1 },
    { form: 'spire', along: 0.62, radius: 0.36, height: 0.8 },
  ],
  /** Needles in a row. */
  sisters: [
    { form: 'spire', along: -0.64, radius: 0.36, height: 0.78 },
    { form: 'spire', along: 0.02, radius: 0.4, height: 1 },
    { form: 'spire', along: 0.64, radius: 0.34, height: 0.88 },
  ],
} as const satisfies Record<string, readonly FormationPart[]>;
/** Arches and groups stand roughly broadside to the camera, so you can see what they are. Radians. */
export const BROADSIDE = { yaw: (Math.PI * 3) / 4, spread: 0.5 } as const;
export type FormationId = keyof typeof FORMATIONS | 'arch';

/** Natural arches. The ship fits through, and people and cars pass underneath. */
export const ARCH = {
  /** Room between the underside and a ship at its usual height. */
  headroom: 3.6,
  /** Thickness (radius) of the thinnest part, and of the legs. They are never quite the same. */
  thin: [1.9, 2.8],
  legs: [3, 4.8],
  /** How much the thickness varies along the way. */
  lumps: 0.16,
  /** Higher makes the opening squarer. */
  squareness: 2.5,
  beads: 40,
  sunk: 3,
  solidSides: 10,
} as const;

/** One kind of rock formation in a level. */
export interface MesaKind {
  formation: FormationId;
  count: number;
  radius: [number, number];
  height: [number, number];
  /** Free space kept around it. Tall rock needs enough to fly through. */
  gap: number;
}
