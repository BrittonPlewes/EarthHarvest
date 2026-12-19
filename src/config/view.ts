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
}

export const SKY_KEYS: readonly SkyKey[] = [
  { t: 0, sky: 0xf2885b, sun: 0xffa560, sunIntensity: 2.6, ambient: 0xd9a0b0, ambientIntensity: 1.3, elevation: 0.45 },
  { t: 0.15, sky: 0x6a4a86, sun: 0xd08ab0, sunIntensity: 1.3, ambient: 0x8f7fc0, ambientIntensity: 1.3, elevation: 0.5 },
  { t: 0.32, sky: 0x141b40, sun: 0x7f9cff, sunIntensity: 1.1, ambient: 0x3d52e0, ambientIntensity: 1.9, elevation: 0.95 },
  { t: 0.7, sky: 0x182250, sun: 0x7f9cff, sunIntensity: 1.1, ambient: 0x4459e0, ambientIntensity: 1.9, elevation: 0.95 },
  { t: 0.87, sky: 0x7a6aa5, sun: 0xffb0a0, sunIntensity: 1.5, ambient: 0xa596cf, ambientIntensity: 1.4, elevation: 0.5 },
  { t: 1, sky: 0xffc98a, sun: 0xffdc9a, sunIntensity: 3, ambient: 0xf0d0c0, ambientIntensity: 1.7, elevation: 0.5 },
];
