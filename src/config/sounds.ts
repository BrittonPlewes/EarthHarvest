/**
 * Every sound is made by code (src/audio/). These are its settings, tuned by ear on the sound test page (`?sounds`).
 * Volumes are 0 to 1, pitches in Hz, times in seconds, rates in Hz (times per second).
 */
export const SOUNDS = {
  mix: {
    /** Starting volume; the player's own setting is kept in the browser. */
    volume: 0.8,
    ambience: 0.7,
    effects: 0.9,
    /** How much quieter everything gets while a card is up. */
    pausedAmbience: 0.5,
  },
  /** The saucer's engine: a low hum that rises with speed. */
  hum: {
    pitch: 48,
    pitchMoving: 82,
    volume: 0.06,
    volumeMoving: 0.11,
    /** How bright it sounds, standing still and at full speed. */
    tone: 380,
    toneMoving: 1100,
    /** A slow waver, so it sounds alive. */
    waverRate: 0.6,
    waver: 1.6,
    /** How quickly it follows the ship's speed. */
    follow: 4,
  },
  /** The tractor beam: a shimmering drone while it is held. */
  beam: {
    pitch: 196,
    /** How far apart its three voices are tuned, in cents. */
    spread: 9,
    volume: 0.11,
    tone: 1500,
    shimmerRate: 7,
    shimmer: 0.35,
    attack: 0.06,
    release: 0.3,
  },
  /** Something rising in the beam: a whistle that climbs as it gets closer to the hatch. */
  lift: {
    pitch: 330,
    pitchTop: 880,
    volume: 0.055,
    vibratoRate: 5.5,
    vibrato: 6,
    /** Extra vibrato as stability runs out, so a wobble is heard before the drop. */
    wobble: 60,
    wobbleRate: 11,
  },
  /** Something taken aboard: a quick rising blip and a little chime. */
  capture: {
    pitch: 420,
    pitchTop: 1250,
    sweep: 0.09,
    chime: 1680,
    chimeLength: 0.35,
    volume: 0.28,
  },
  /** Something lost from the beam: a falling slide whistle. */
  drop: {
    pitch: 950,
    pitchBottom: 140,
    length: 0.75,
    volume: 0.16,
  },
  /** Desert air: filtered noise that swells and fades in slow gusts. */
  wind: {
    volume: 0.2,
    tone: 420,
    sweep: 260,
    gustRate: 0.07,
    gusts: 0.55,
    /** Narrower sounds more like whistling. 0.3 to 3 is useful. */
    narrow: 0.7,
  },
  /** Crickets, each chirping on its own, quieter as dawn comes. */
  crickets: {
    count: 4,
    pitch: 4300,
    volume: 0.05,
    pulsesPerChirp: 3,
    pulseRate: 28,
    /** Seconds between chirps, give or take a third. */
    gap: 0.9,
    /** From this share of the night they fall silent, gone by `quietBy`. */
    quietFrom: 0.78,
    quietBy: 0.93,
  },
} as const;

export type SoundSettings = { -readonly [G in keyof typeof SOUNDS]: { -readonly [K in keyof (typeof SOUNDS)[G]]: number } };
