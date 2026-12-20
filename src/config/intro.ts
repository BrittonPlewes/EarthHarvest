/** The opening picture: the saucer above the Earth. Meters and radians, only for looks. */
export const INTRO = {
  space: 0x03040c,
  /** Where the sunlight comes from. */
  sunFrom: [-0.9, 0.35, 0.45] as [number, number, number],
  earth: { radius: 34, center: [0, -46, -36] as [number, number, number], tilt: 0.25, lean: -0.6, spin: 0.012 },
  ship: { bob: 0.25, sway: 0.4 },
  camera: {
    from: [0, 5, 30] as [number, number, number],
    at: [0, -6, -10] as [number, number, number],
    fov: 40,
    tallFov: 70,
    /** On a wide screen the picture moves this share of the width, so the ship sits left of the words. */
    wideShift: 0.2,
    /** On a tall screen it moves this share of the height, so the ship sits above the words. */
    tallLift: 0.3,
  },
  /** After Descend: how long the dive takes, where the camera chases it from, and when the evening light fades in. */
  dive: { sec: 2.6, behind: [0, 7, 22] as [number, number, number], fadeFrom: 0.72, flash: 0xffc89a },
  stars: 1600,
  starSeed: 7,
} as const;
