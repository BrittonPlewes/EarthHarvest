/** How a night fits into the trip along the road. */
export interface JourneyConfig {
  /** Where this night is played, and where the road leads. */
  place: string;
  next: string;
  miles: number;
  /** The mothership takes the ship back on board after this night. The road sign doesn't know about that. */
  recalled: boolean;
  /** The mothership blew up some nights ago. What calls the ship now is what is left of the hive. */
  remnant: boolean;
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

/** How the ship comes up the road at the start of a night. Only for looks: the clock starts afterwards. */
export const ARRIVAL = {
  /** It starts this far down the road, outside the map. The land ends a little behind the camera there. */
  distance: 74,
  /** Low over the asphalt at first, as in the race. */
  altitude: 5.5,
  /** From this share of the way on, it eases into the exact height at which the night starts. */
  settle: 0.8,
  /** Behind the ship, until it swings up to the usual view. `hold` is the share of the way before it starts to. */
  camera: { back: 17, up: 10.5, lookAhead: 32, lookUp: 2, fov: 52, portraitFov: 74, hold: 0.4 },
  /** Things further away are drawn than usual, because this view shows the horizon. */
  drawDistance: 170,
} as const;

/** Miles on the sign. Only for looks. */
export const milesAfter = (night: number): number => 18 + ((night * 37) % 71);
