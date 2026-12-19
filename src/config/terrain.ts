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

/** The shape of rock formations. Shares are of the radius, which is the widest reach of the foot. */
export const MESA = {
  /** Directions in which the shape is worked out, and how many of those physics uses. */
  directions: 64,
  solidSides: 32,
  /** How far the foot reaches below ground, so no gap shows on slopes. */
  sunk: 6,
  /** Width across, as a share of the length. Cliffs at the edge of the map must stay wide, to leave no gaps. */
  width: { mesa: [0.68, 1], spire: [0.82, 1], rim: [0.88, 1] },
  /** How much the outline bulges in and out. */
  bulge: { mesa: 0.16, rim: 0.06 },
  /** Taller than this many times its radius makes it a spire. */
  spire: 3.2,
  /** The slope of rubble at the foot. Steep enough that nothing comes to rest on it. */
  scree: { mesa: [0.14, 0.24], spire: [0.26, 0.34], steepness: 1.2 },
  /** How much the cliffs lean inward up to the top. */
  lean: [0.04, 0.09],
  /** Some big ones have a second, smaller cliff on top. */
  shoulder: { chance: 0.55, minHeight: 18, at: [0.5, 0.68], inset: [0.12, 0.2] },
} as const;

/** One kind of rock formation in a level. */
export interface MesaKind {
  count: number;
  radius: [number, number];
  height: [number, number];
  /** Free space kept around it. Tall rock needs enough to fly through. */
  gap: number;
}
