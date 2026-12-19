/** Presentation only. Nothing here changes how the game plays. */
export const VIEW = {
  camera: {
    yaw: Math.PI / 4,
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
  /** People and things further from the ship than this are out of view, so they aren't drawn. */
  drawDistance: 100,
} as const;

/** Lighting through the night. `t` is level progress: 0 = sunset, 1 = dawn. */
export interface SkyKey {
  t: number;
  sky: number;
  sun: number;
  sunIntensity: number;
  ambient: number;
  ambientIntensity: number;
  /** Sun or moon height above the horizon, in radians. */
  elevation: number;
  /**
   * Compass angle of the sun or moon. The camera looks toward -2.36 (the same as 3.93), so a low
   * light stays near there: ahead on the left in the evening, ahead on the right toward dawn.
   */
  azimuth: number;
  /** Distance at which things vanish in the haze. Lower is thicker. */
  hazeFar: number;
  /** Light caught in the haze on the side of the sun or moon. Strongest when that is low. */
  glow: number;
  glowStrength: number;
}

export const SKY_KEYS: readonly SkyKey[] = [
  // The sun sets...
  { t: 0, sky: 0xf2885b, sun: 0xffa560, sunIntensity: 2.6, ambient: 0xd9a0b0, ambientIntensity: 1.3, elevation: 0.42, azimuth: -1.6, hazeFar: 165, glow: 0xffa34d, glowStrength: 1 },
  { t: 0.12, sky: 0x84507f, sun: 0xd88aa0, sunIntensity: 1.4, ambient: 0x9a80bc, ambientIntensity: 1.3, elevation: 0.42, azimuth: -1.55, hazeFar: 165, glow: 0xff6f5c, glowStrength: 0.85 },
  // ...the moon rises...
  { t: 0.24, sky: 0x343270, sun: 0x8f98e8, sunIntensity: 1.1, ambient: 0x6468d0, ambientIntensity: 1.6, elevation: 0.5, azimuth: -1.4, hazeFar: 170, glow: 0x8fa8ff, glowStrength: 0.75 },
  { t: 0.38, sky: 0x141b40, sun: 0x7f9cff, sunIntensity: 1.1, ambient: 0x3d52e0, ambientIntensity: 1.9, elevation: 0.95, azimuth: -0.3, hazeFar: 190, glow: 0x7f9cff, glowStrength: 0.15 },
  { t: 0.64, sky: 0x182250, sun: 0x7f9cff, sunIntensity: 1.1, ambient: 0x4459e0, ambientIntensity: 1.9, elevation: 0.95, azimuth: 1.85, hazeFar: 190, glow: 0x7f9cff, glowStrength: 0.15 },
  // ...and sets...
  { t: 0.77, sky: 0x3f4384, sun: 0xa3a4ec, sunIntensity: 1.1, ambient: 0x7478d4, ambientIntensity: 1.6, elevation: 0.5, azimuth: 2.95, hazeFar: 170, glow: 0x9db0ff, glowStrength: 0.75 },
  // ...and the sun comes up.
  { t: 0.89, sky: 0x8a6fa5, sun: 0xffb0a0, sunIntensity: 1.6, ambient: 0xa996cf, ambientIntensity: 1.4, elevation: 0.42, azimuth: 3.05, hazeFar: 160, glow: 0xff8f86, glowStrength: 0.85 },
  { t: 1, sky: 0xffc98a, sun: 0xffdc9a, sunIntensity: 3, ambient: 0xf0d0c0, ambientIntensity: 1.7, elevation: 0.45, azimuth: 3.1, hazeFar: 155, glow: 0xffd07a, glowStrength: 0.95 },
];
