/** The mothership from the inside, high above the Earth. Only for looks. */
export const ORBIT = {
  space: 0x02030a,
  stars: { count: 1400, distance: 385, seed: 11 },
  earth: {
    radius: 188,
    distance: 320,
    /** How far below the horizon its middle is, in radians. A little less, and more of the curve shows. */
    below: 1.08,
    /** It shifts by this share of how far the ship flies, so it looks far away but not painted on. */
    parallax: 0.12,
    spin: 0.006,
    /** Turned so that the ice around the pole stays out of the picture. */
    lean: [-0.5, 0, -0.15] as [number, number, number],
    /** Where the sunlight on it comes from, so part of it is in the dark. */
    sunFrom: [-0.75, 0.55, 0.05] as [number, number, number],
  },
  sunlight: { from: [-0.55, 1, 0.35] as [number, number, number], color: 0xfff1dc, intensity: 1.7 },
  ambient: { above: 0xb4b9ee, below: 0x4f8fd8, intensity: 1.35 },
  floor: { glass: 0x86b4e6, glassAlpha: 0.2, metal: 0x59618a, dark: 0x343a5c },
  field: { height: 6.5, holds: 0x5fe6ff, fails: 0xff5a4a, /** Flickers for this long as it gives way. */ failSec: 1.1 },
  /** The end of the mothership: how long the flash and the fireball last, and the camera that looks back at it. */
  end: {
    flashSec: 0.7,
    fireSec: 3.2,
    debris: 150,
    fireballs: 46,
    camera: { ahead: 30, up: 9, aside: 9, fov: 58, portraitFov: 80, swingSec: 1.7 },
    drawDistance: 260,
  },
  door: { shut: 0xff6a3c, open: 0xd8f6ff },
} as const;
