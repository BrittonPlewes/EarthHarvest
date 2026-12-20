/** Presentation only. Nothing here changes how the game plays. */
export const VIEW = {
  camera: {
    /** Turned a little, so things are seen from a corner. Up on the screen is still mostly up on the map (-z), where the road leads. */
    yaw: 0.35,
    /** Radians below the horizon. Lower shows more of the distance, so check `drawDistance` and the shadow area too. */
    pitch: 0.725,
    distance: 50,
    portraitDistance: 66,
    fov: 38,
    /** Height the camera looks at, between the ground and the ship. */
    lookHeight: 5,
    /** Seconds of travel the camera looks ahead. */
    lead: 0.3,
    follow: 5,
    /** Slower up and down, so hills don't rock the view. */
    followHeight: 2.5,
  },
  maxPixelRatio: 2,
  /** Phones get the smaller shadow map. */
  shadowMapSize: { desktop: 2048, touch: 1024 },
  shadowExtent: 68,
  /** The shadow area lies this far ahead of the ship, because the camera sees more of what's beyond it. */
  shadowAhead: 20,
  /** How far toward the sun or moon things are included that may cast a shadow. Cliffs near sunset reach far. */
  shadowReach: 170,
  /** People and things further from the ship than this are out of view, so they aren't drawn. */
  drawDistance: 100,
  /** How far the camera moves before working out again which unmoving things are in the picture. */
  redrawAfter: 5,
  /** Phones and tablets: a wider view, and thinner haze because contrast is harder to see on a small screen. */
  touch: { zoomOut: 1.3, haze: 0.75, sidewaysDrawDistance: 120 },
  /** Real light from lamps costs time for every pixel. The nearest ones get it. */
  maxLamps: { desktop: 6, touch: 3 },
} as const;

/** Lowering the resolution when frames take too long. */
export const SHARPNESS = {
  /** Slower than this is worth doing something about: a bit under 50 frames per second. */
  slowFrameSec: 0.0205,
  measureSec: 1.5,
  /** The start of the game doesn't count, because everything is still being prepared. */
  warmUpSec: 3,
  /** Each step leaves this share of the pixels across. */
  step: 0.82,
  lowest: 1.1,
  /** A step has to bring the frame time down to this share, or it is taken back. */
  worthIt: 0.95,
  pauseSec: 0.25,
} as const;

/** Glows of nearby lights, also from just outside the picture, so you know they are there. */
/** Until it is found, the mothership sends out rings like sonar, flat just under the ship. Meters and seconds. */
export const SONAR = { color: 0x58ffb4, speed: 60, periodSec: 4.2, reach: 270, width: 2.2, wake: 7, below: 1.6, strength: 0.65, beyond: 70 } as const;
/** The mothership leaving once the quota is met: how long it takes to climb out of sight, and how high it goes. */
export const DEPART = { sec: 4, climb: 140 } as const;

export const GLOWS = {
  /** Meters outside the picture at which a glow has faded away. */
  police: { reach: 36, size: 0.8, strength: 1.5 },
  headlights: { reach: 26, size: 0.5, strength: 0.7 },
  truckStop: { reach: 36, size: 0.85, strength: 0.8 },
  lamps: { reach: 40, size: 0.8, strength: 0.9 },
  fire: { reach: 46, size: 1, strength: 1.2 },
  /** Rare things shimmer, so a careful pilot notices them from a distance. */
  finds: { reach: 30, size: 0.75, strength: 1.4 },
  /** The road sign at the way out. */
  sign: { reach: 40, size: 0.9, strength: 0.7 },
  /** Around a light that is in the picture itself, the glow is this much smaller and fainter. */
  inView: { size: 0.42, strength: 0.6 },
  /** How much of the glow is left in full daylight. */
  inDaylight: 0.3,
} as const;

/** The sky's own color and light through the night. `t` is level progress: 0 = evening, 1 = morning. */
export interface SkyKey {
  t: number;
  sky: number;
  /** Light from the sky, without the sun or moon. */
  ambient: number;
  ambientIntensity: number;
  /** Distance at which things vanish in the haze. Lower is thicker. */
  hazeFar: number;
}

export const SKY_KEYS: readonly SkyKey[] = [
  { t: 0, sky: 0xf2885b, ambient: 0xd9a0b0, ambientIntensity: 1.3, hazeFar: 165 },
  { t: 0.12, sky: 0xa85a72, ambient: 0xb888b8, ambientIntensity: 1.55, hazeFar: 160 },
  { t: 0.2, sky: 0x4a3a78, ambient: 0x7c74d0, ambientIntensity: 1.65, hazeFar: 165 },
  { t: 0.38, sky: 0x141b40, ambient: 0x3d52e0, ambientIntensity: 1.9, hazeFar: 190 },
  { t: 0.62, sky: 0x182250, ambient: 0x4459e0, ambientIntensity: 1.9, hazeFar: 190 },
  { t: 0.8, sky: 0x4d4488, ambient: 0x847cd4, ambientIntensity: 1.65, hazeFar: 165 },
  { t: 0.88, sky: 0xb0748e, ambient: 0xc09cc4, ambientIntensity: 1.6, hazeFar: 155 },
  { t: 1, sky: 0xffc98a, ambient: 0xf0d0c0, ambientIntensity: 1.7, hazeFar: 155 },
];

const DEG = Math.PI / 180;

/**
 * The sun and moon turn around a tilted axis, as in the real sky. The camera faces north on a
 * summer night far from the equator: they set ahead on the left, and rise ahead on the right.
 */
export const SKY_AXIS = { latitude: 50 * DEG, declination: 27 * DEG } as const;

/** Something that crosses the sky and gives light. */
export interface SkyBody {
  /** Turn around the axis at moments of the night: 0 is its highest point, and about ±127 degrees is the horizon. */
  path: readonly { t: number; turn: number }[];
  /** At the horizon, and high up. */
  color: readonly [number, number];
  intensity: number;
  /** The glow it makes in the haze, at the horizon and high up. */
  glow: readonly [number, number];
  glowStrength: readonly [number, number];
}

export const SKY_BODIES: readonly SkyBody[] = [
  {
    // The sun: sets early in the night, passes below the horizon, and comes up again at the end.
    path: [{ t: 0, turn: 82 * DEG }, { t: 0.14, turn: 127 * DEG }, { t: 0.86, turn: 233 * DEG }, { t: 1, turn: 278 * DEG }],
    color: [0xff6a3c, 0xffc684],
    intensity: 3,
    glow: [0xff7048, 0xffb860],
    glowStrength: [0.9, 0.75],
  },
  {
    // The moon: comes up just as the sun goes under, so the dark in between is short.
    path: [{ t: 0.14, turn: -127 * DEG }, { t: 0.82, turn: 127 * DEG }],
    color: [0xa9a4f0, 0x7f9cff],
    intensity: 1.6,
    glow: [0x9aa8ff, 0x7f9cff],
    glowStrength: [0.7, 0.1],
  },
];

/** How things change with the height of the sun or moon, in radians above the horizon. */
export const SKY_HEIGHTS = {
  /** Direct light fades out between these, so that nothing jumps when it goes under. */
  light: [0.01, 0.14],
  /** From here on up it has its daytime or midnight color. */
  high: 0.5,
  /** The glow lingers until it is this far below. */
  afterglow: -0.09,
} as const;
