/** How unloading at the mothership looks. Only for looks: the pace is `secPerUnload` in the level. */
export const UNLOAD = {
  /** Seconds for one thing to rise from the ship into the mothership. */
  riseSec: 1.4,
  /** How far below the mothership's middle it goes in. */
  belly: 2.6,
  /** How far the path bows out to the side, so things don't all follow one line. */
  sway: 1.2,
  /** The stream of light between the ship and the mothership. */
  stream: { radius: 1.1, color: 0x8ff0ff, opacity: 0.22 },
  glow: 0x6be3ff,
  /** At most this many on the way at once. */
  max: 12,
  /** How big they are drawn, so they read from the camera. */
  scale: 1.7,
} as const;
