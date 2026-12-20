/** How a night fits into the trip along the road. */
export interface JourneyConfig {
  /** Where this night is played, and where the road leads. */
  place: string;
  next: string;
  miles: number;
  /** How many special requests the mothership has. */
  requests: number;
}

export const JOURNEY = {
  /** The ship flies in this far from the edge of the map, at this speed. */
  startMargin: 8,
  startSpeed: 14,
  /** The way out is this far from the edge at the other end. The ship leaves once it is this close to it. */
  exitMargin: 7,
  exitRadius: 7,
  /** Kept free around both ends of the road. */
  room: 11,
  /** The mothership is this far from the middle of the map on both axes, but not so far down that it is right by the start. */
  mothership: { near: 28, far: 78, down: 50 },
  /** It hangs this far behind its drop-off circle, as seen by the camera. Nothing tall may stand there. */
  hull: { behind: 17, room: 16 },
  /** The road sign stands this far before the exit, and this far from the asphalt. */
  sign: { before: 20, back: 7, room: 7, postGap: 4.2, post: { radius: 0.35, halfHeight: 4 } },
} as const;

/** Miles on the sign. Only for looks. */
export const milesAfter = (night: number): number => 18 + ((night * 37) % 71);
