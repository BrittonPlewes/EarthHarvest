/** The shape of the land. */
export const TERRAIN = {
  /** Size of one ground tile, in meters. */
  cell: 5,
  /** Ground generated beyond the playable area, so the camera never sees the end of it. */
  margin: 90,
  /** Hills: total height, and the distance from one to the next. */
  hills: { height: 15, spacing: 58 },
  bumps: { height: 1.6, spacing: 21 },
  /** Camps and the mothership sit on level ground, blending into the hills over this distance. */
  flatBlend: 16,
} as const;

export const MESA = {
  sides: 10,
  /** Radius at the top, as a share of the radius at the bottom. */
  taper: 0.72,
  /** How far the foot reaches below ground, so no gap shows on slopes. */
  sunk: 6,
} as const;

/** One kind of rock formation in a level. */
export interface MesaKind {
  count: number;
  radius: [number, number];
  height: [number, number];
  /** Free space kept around it. Tall rock needs enough to fly through. */
  gap: number;
}
