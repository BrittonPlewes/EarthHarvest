/**
 * The music, written as data and played by code (src/audio/music.ts).
 *
 * A piece loops a few bars of chords. It is made of parts, and each part belongs to a layer:
 * `calm` plays all night, `noticed` joins once people grow suspicious or heat rises, `chased` once pursuers are on the ship.
 * A part can also leave when the music gets more intense (`until`), as the calm bass makes way for the driving one.
 *
 * Patterns are 16 steps to a bar (12 in 6/8), one character per step:
 * - drums and stabs: `x` hit, `o` softer hit, `.` rest; toms take a digit instead, 0 the highest drum;
 * - bass and pluck: a digit picks a note of the bar's chord (0 its root, 1 third, 2 fifth, 3 root an octave up,
 *   4 the fifth below), `-` holds, `.` rests.
 * Pitches are semitones above the piece's key note.
 */

export type Layer = "calm" | "noticed" | "chased";
export const LAYERS: readonly Layer[] = ["calm", "noticed", "chased"];

export interface Chord {
  /** Semitones above the key note. */
  root: number;
  minor: boolean;
}
export type Instrument =
  | "bass"
  | "heavyBass"
  | "pluck"
  | "banjo"
  | "fiddle"
  | "pad"
  | "organ"
  | "chick"
  | "stab"
  | "washboard"
  | "clap"
  | "kick"
  | "bigKick"
  | "snare"
  | "bigSnare"
  | "tom"
  | "crash"
  | "hat"
  | "shaker";

export interface Part {
  instrument: Instrument;
  layer: Layer;
  /** Leaves once the music reaches this layer. */
  until?: Layer;
  /** One pattern per bar, repeated if shorter than the chords. */
  pattern: readonly string[];
  /** Octave shift from the key note. */
  octave?: number;
  volume: number;
}

export interface Piece {
  /** Beats per minute, counting quarter notes. */
  tempo: number;
  /** Steps (sixteenth notes) to a bar: 16 for 4/4, 12 for 6/8. Patterns are this long. */
  stepsPerBar?: number;
  /** The key note, as a MIDI number (50 is the D below middle C). */
  key: number;
  chords: readonly Chord[];
  parts: readonly Part[];
  /** The theremin tune: [step from the start of the loop, semitones, length in steps]. Plays every `leadEvery` loops. */
  lead: readonly (readonly [number, number, number])[];
  leadEvery: number;
  leadVolume: number;
  /** The lead's octave shift from the key note. */
  leadOctave: number;
}

/** Desert nights: a sparse spaghetti-western shuffle in D minor, with a theremin from outer space. */
export const DESERT: Piece = {
  tempo: 92,
  key: 50,
  // Dm, B flat, Gm, A
  chords: [
    { root: 0, minor: true },
    { root: -4, minor: false },
    { root: 5, minor: true },
    { root: 7, minor: false },
  ],
  parts: [
    // Calm: nobody is looking. The pad and slow bass keep it moving, with the theremin now and then.
    {
      instrument: "pad",
      layer: "calm",
      pattern: ["x---------------"],
      octave: 0,
      volume: 0.05,
    },
    {
      instrument: "bass",
      layer: "calm",
      until: "chased",
      pattern: ["0-------2---4---"],
      octave: -1,
      volume: 0.22,
    },
    // Noticed: the twangy pluck and the shaker join in.
    {
      instrument: "pluck",
      layer: "noticed",
      pattern: ["0..2..1.3..2..1.", "0..2..1.3..1.2.."],
      octave: 1,
      volume: 0.11,
    },
    {
      instrument: "shaker",
      layer: "noticed",
      pattern: ["..o...o...o...oo"],
      volume: 0.05,
    },
    // Chased: heavy drums, a growling bass, and brass stabs.
    {
      instrument: "heavyBass",
      layer: "chased",
      pattern: [
        "0..0..0.0..0.32.",
        "0..0..0.0..0.4.3",
        "0..0..0.0..0.32.",
        "0.0.0.0.3.3.2.4.",
      ],
      octave: -1,
      volume: 0.2,
    },
    {
      instrument: "bigKick",
      layer: "chased",
      pattern: [
        "x..x..x.x..x..x.",
        "x..x..x.x..x..x.",
        "x..x..x.x..x..x.",
        "x.x.x.x.x.x.x.xx",
      ],
      volume: 0.5,
    },
    {
      instrument: "bigSnare",
      layer: "chased",
      pattern: [
        "....x..o....x...",
        "....x..o....x..o",
        "....x..o....x...",
        "....x.......x...",
      ],
      volume: 0.2,
    },
    {
      instrument: "tom",
      layer: "chased",
      pattern: [
        "................",
        "................",
        "................",
        "........0.1.2233",
      ],
      volume: 0.3,
    },
    {
      instrument: "crash",
      layer: "chased",
      pattern: [
        "x...............",
        "................",
        "................",
        "................",
      ],
      volume: 0.09,
    },
    {
      instrument: "hat",
      layer: "chased",
      pattern: ["xoxoxoxoxoxoxoxo"],
      volume: 0.04,
    },
    {
      instrument: "stab",
      layer: "chased",
      pattern: [
        "x..........x....",
        "......x.........",
        "x..........x....",
        "x..x..x.........",
      ],
      octave: 0,
      volume: 0.07,
    },
  ],
  lead: [
    [0, 7, 6],
    [8, 12, 8],
    [16, 10, 4],
    [20, 8, 4],
    [24, 7, 8],
    [32, 5, 6],
    [38, 3, 2],
    [40, 2, 8],
    [48, -1, 4],
    [52, 2, 4],
    [56, 7, 8],
  ],
  leadEvery: 2,
  leadVolume: 0.07,
  leadOctave: 1,
};

/**
 * Harvest Valley: a lazy country waltz in 6/8, in G, that keeps drifting somewhere it shouldn't (C minor, E flat).
 * The chase is a hoedown gone wrong.
 */
export const VALLEY: Piece = {
  tempo: 99,
  stepsPerBar: 12,
  key: 55,
  // G, Em, C, Cm, G, E flat, Am, D
  chords: [
    { root: 0, minor: false },
    { root: -3, minor: true },
    { root: 5, minor: false },
    { root: 5, minor: true },
    { root: 0, minor: false },
    { root: -4, minor: false },
    { root: 2, minor: true },
    { root: 7, minor: false },
  ],
  parts: [
    // Calm: an organ, and a plodding boom-chick.
    { instrument: 'organ', layer: 'calm', pattern: ['x-----------'], volume: 0.035 },
    { instrument: 'bass', layer: 'calm', until: 'chased', pattern: ['0.....4.....'], octave: -1, volume: 0.22 },
    { instrument: 'chick', layer: 'calm', until: 'chased', pattern: ['..o.o...o.o.'], volume: 0.06 },
    // Noticed: a banjo picking, a fiddle drone and a washboard.
    { instrument: 'banjo', layer: 'noticed', pattern: ['0.2.3.1.2.3.', '0.3.2.1.3.2.'], octave: 1, volume: 0.07 },
    { instrument: 'fiddle', layer: 'noticed', until: 'chased', pattern: ['2-----------'], octave: 0, volume: 0.035 },
    { instrument: 'washboard', layer: 'noticed', pattern: ['..o.x...o.x.'], volume: 0.04 },
    // Chased: stomps and claps, a growling bass, the banjo at double speed and fiddle stabs.
    { instrument: 'heavyBass', layer: 'chased', pattern: ['0..0.03..2.0', '0..0.04..3.2'], octave: -1, volume: 0.2 },
    { instrument: 'bigKick', layer: 'chased', pattern: ['x.....x..x..'], volume: 0.5 },
    { instrument: 'clap', layer: 'chased', pattern: ['...x.....x.o'], volume: 0.12 },
    { instrument: 'banjo', layer: 'chased', pattern: ['023102310231', '031203120312'], octave: 1, volume: 0.05 },
    { instrument: 'fiddle', layer: 'chased', pattern: ['3.....2..1..', '3.....4..2..'], octave: 1, volume: 0.06 },
    { instrument: 'tom', layer: 'chased', pattern: ['............', '............', '............', '......0.1233'], volume: 0.3 },
    { instrument: 'crash', layer: 'chased', pattern: ['x...........', '............', '............', '............'], volume: 0.09 },
    { instrument: 'hat', layer: 'chased', pattern: ['xoxoxoxoxoxo'], volume: 0.035 },
  ],
  lead: [
    [0, 7, 6],
    [6, 9, 6],
    [12, 7, 12],
    [24, 5, 6],
    [30, 4, 6],
    [36, 3, 12],
    [48, 2, 6],
    [54, 4, 6],
    [60, 7, 12],
    [72, 3, 12],
    [84, 9, 6],
    [90, 2, 6],
  ],
  leadEvery: 2,
  leadVolume: 0.065,
  leadOctave: 1,
};

export const MUSIC = {
  /** Bars a layer takes to fade in or out, starting on a bar line. */
  fadeBars: 1,
  /** Seconds the music stays at a level before it calms down again, so it doesn't flap. */
  holdSec: 8,
  /** People this close who are suspicious or worse make the music `noticed`. */
  noticedRange: 70,
  /** Heat at which the music becomes `noticed` anyway. */
  noticedHeat: 0.1,
  /** The pluck's echo, in steps, and how much of it comes back. */
  echoSteps: 3,
  echoFeedback: 0.35,
  echoLevel: 0.45,
} as const;
