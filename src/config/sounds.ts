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
    music: 0.45,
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
  /** The tractor beam: a low, bassy wobble while it is held. */
  beam: {
    pitch: 55,
    /** How far apart its two voices are tuned, in cents: a slow beating between them. */
    spread: 12,
    volume: 0.11,
    /** How bright it gets at the top of each wobble, and at the bottom. */
    tone: 520,
    toneLow: 140,
    /** Wobbles per second. */
    wobbleRate: 4.5,
    attack: 0.12,
    release: 0.35,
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
  /** The valley's air: softer than the desert wind, and higher, like leaves rustling. */
  breeze: {
    volume: 0.12,
    tone: 1600,
    sweep: 700,
    gustRate: 0.11,
    gusts: 0.7,
    narrow: 0.5,
  },
  /** Frogs croaking near the water and woods: each croak a quick rattle. */
  frogs: {
    count: 3,
    pitch: 150,
    rattle: 32,
    length: 0.28,
    volume: 0.05,
    /** Seconds between croaks, give or take half. */
    gap: 2.4,
  },
  /** The festival's stage: a house beat, muffled from afar, and its crowd. */
  stage: {
    tempo: 124,
    volume: 1.4,
    /** Heard up to this far away, in meters. */
    reach: 110,
    /** How bright it sounds from afar, and right at the stage (Hz). */
    muffled: 260,
    clear: 6000,
    /** The night's own music steps back by this much right at the stage. */
    dip: 0.85,
    /** How loud the crowd cheers, and seconds between cheers, give or take half. */
    cheer: 0.25,
    cheerGap: 16,
    /** The crowd cheers when someone is taken up within this far of the stage. */
    cheerRange: 30,
  },
  /** A protest: the crowd's murmur, the megaphone and the chant. */
  rally: {
    volume: 0.6,
    reach: 90,
    /** How high the speaker's voice is, in hertz. */
    speaker: 150,
    megaphone: 0.4,
    chant: 0.6,
    voices: 7,
    /** Beats per minute of the chant. */
    tempo: 150,
    cheer: 0.4,
    cheerGap: 14,
  },
  /** The crowd in a rodeo's stands: a murmur, and cheers. */
  crowd: {
    volume: 0.5,
    reach: 90,
    cheer: 0.6,
    cheerGap: 9,
    /** Cheers when someone is taken up within this far of the middle of the ring. */
    cheerRange: 40,
  },
  /** An owl in the woods: hoo, hoo-hoo. */
  owl: {
    pitch: 390,
    volume: 0.05,
    /** Seconds between calls, give or take half. */
    gap: 28,
  },
  /** Farm dogs far off. They bark more often while people nearby panic. */
  dogs: {
    pitch: 520,
    volume: 0.06,
    gap: 22,
    /** How much sooner they bark when someone screams or gasps nearby. */
    roused: 0.25,
  },
  /** The city at night: a low roar of traffic, and things now and then (seconds between each, give or take half). */
  city: {
    roar: 0.09,
    roarTone: 260,
    neon: 0.006,
    carVolume: 0.08,
    carGap: 9,
    sirenVolume: 0.025,
    sirenGap: 45,
    hornVolume: 0.03,
    hornGap: 25,
    pigeonVolume: 0.04,
    pigeonGap: 14,
    trainVolume: 0.06,
    trainGap: 70,
  },
  /** On board the mothership. */
  aboard: {
    drone: 0.09,
    vents: 0.02,
    alarmVolume: 0.03,
    alarmGap: 5,
    groanVolume: 0.12,
    groanGap: 14,
    fieldVolume: 0.13,
    warningVolume: 0.05,
    airlockVolume: 0.2,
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
  /** People, cartoony. Each gets their own pitch, somewhere between `low` and `high`. */
  voice: {
    low: 150,
    high: 420,
    screamVolume: 0.13,
    screamLength: 1.1,
    /** How far the pitch climbs during a scream, as a multiple. */
    screamRise: 1.6,
    gaspVolume: 0.2,
    gaspLength: 0.32,
    /** Only people this close are heard gasping, at most one every `gaspEvery` seconds. */
    hearing: 55,
    gaspEvery: 0.35,
    /** Now and then someone dropped from the beam gives a classic movie yelp, at most once every `yelpEvery` seconds. */
    yelpChance: 0.2,
    yelpEvery: 20,
    yelpVolume: 0.16,
    /** The yelp's starting pitch; its cries climb to almost twice this. */
    yelpPitch: 540,
  },
  /** Livestock: heard when lifted, and when they panic nearby. */
  animals: {
    volume: 0.1,
    moo: 105,
    mooLength: 1.3,
    baa: 380,
    baaLength: 0.7,
    oink: 160,
    cluck: 950,
    neigh: 620,
    neighLength: 1.1,
  },
  /** Sirens: a British two-tone "nee-naw", to one side and only loud once they are close. */
  siren: {
    low: 690,
    high: 920,
    /** Seconds for one nee and one naw. The FBI's is quicker. */
    cycle: 1.1,
    fbiCycle: 0.6,
    volume: 0.05,
    /** Heard from this far away, in meters. */
    reach: 110,
    /** How sharply they fade with distance: 1 evenly, higher keeps far sirens very quiet until they come close. */
    falloff: 4,
    /** How many can be heard at once, nearest first. */
    most: 3,
  },
  /** A gunshot: a sharp crack and a thump. */
  shot: {
    volume: 0.22,
    crack: 2400,
    thump: 140,
    length: 0.25,
  },
  /** The hive's guards: a zap that falls, and what they say when the beam takes them. */
  ray: { volume: 0.07, pitch: 1900, pitchBottom: 240, length: 0.17 },
  hive: { volume: 0.13, pitch: 520, length: 0.6 },
  /** The mothership's end. */
  doom: { volume: 0.5, length: 5.5 },
  /** A bullet hitting the hull: a metal clang. */
  hit: {
    pitch: 330,
    volume: 0.14,
    ring: 0.7,
  },
  /** Something heavy landing or breaking. */
  crash: {
    volume: 0.22,
    tone: 500,
    length: 0.45,
    /** Wrecks rattle on for a while. */
    rattle: 0.6,
  },
  /** Fuel going up: a deep boom that rumbles away. */
  explosion: {
    volume: 0.32,
    tone: 380,
    length: 2.2,
    drop: 85,
  },
  /** Sewage: a wet splat and a blorp. */
  splat: {
    volume: 0.3,
    tone: 300,
    blorp: 190,
  },
  /** Short pieces of music for winning, losing, the quota, requests and the end of the race. */
  stings: {
    volume: 0.55,
  },
  /** The dive from space to the Earth. */
  dive: {
    volume: 0.22,
    pitch: 110,
  },
  /** The hive's monitor coming on: radio crackle. */
  crackle: {
    volume: 0.09,
    tone: 2200,
    length: 0.7,
    pops: 26,
  },
  /** A warning from the hive: a low, uneasy chord. */
  chord: {
    root: 110,
    volume: 0.09,
    attack: 0.35,
    length: 2.6,
    tone: 900,
    /** How far it sags in pitch as it fades, in cents. */
    sag: 40,
  },
} as const;

export type SoundSettings = { -readonly [G in keyof typeof SOUNDS]: { -readonly [K in keyof (typeof SOUNDS)[G]]: number } };
