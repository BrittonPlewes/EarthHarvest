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
 *   4 the fifth below; for walking lines 5 the second, 6 the fourth, 7 the note below the root, 8 the seventh),
 *   or a letter for a note whatever the chord (`a` the key note, `b` a semitone up, ... `l`), `-` holds, `.` rests.
 * Pitches are semitones above the piece's key note.
 */

export type Layer = 'calm' | 'noticed' | 'chased';
export const LAYERS: readonly Layer[] = ['calm', 'noticed', 'chased'];

export interface Chord {
  /** Semitones above the key note. */
  root: number;
  minor: boolean;
  /** Adds a seventh this many semitones above the root (10 for a minor or dominant seventh, 11 for a major seventh). */
  seventh?: number;
}
export type Instrument =
  | 'bass'
  | 'heavyBass'
  | 'pluck'
  | 'banjo'
  | 'fiddle'
  | 'pad'
  | 'organ'
  | 'chick'
  | 'epiano'
  | 'walk'
  | 'brush'
  | 'twang'
  | 'snap'
  | 'arp'
  | 'synth'
  | 'star'
  | 'stab'
  | 'washboard'
  | 'clap'
  | 'kick'
  | 'bigKick'
  | 'snare'
  | 'bigSnare'
  | 'tom'
  | 'crash'
  | 'hat'
  | 'shaker';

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
  /** Plays on the beat even when the piece swings. */
  straight?: boolean;
}

export interface Piece {
  /** Beats per minute, counting quarter notes. */
  tempo: number;
  /** Steps (sixteenth notes) to a bar: 16 for 4/4, 12 for 6/8. Patterns are this long. */
  stepsPerBar?: number;
  /** How late the second eighth of each beat comes, in steps: 0 straight, about 0.6 for a jazzy swing. */
  swing?: number;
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
  /** Semitones to raise the key by at each intensity (calm, noticed, chased), for a lift near the end. */
  raise?: readonly number[];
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
      instrument: 'pad',
      layer: 'calm',
      pattern: ['x---------------'],
      octave: 0,
      volume: 0.05,
    },
    {
      instrument: 'bass',
      layer: 'calm',
      until: 'chased',
      pattern: ['0-------2---4---'],
      octave: -1,
      volume: 0.22,
    },
    // Noticed: the twangy pluck and the shaker join in.
    {
      instrument: 'pluck',
      layer: 'noticed',
      pattern: ['0..2..1.3..2..1.', '0..2..1.3..1.2..'],
      octave: 1,
      volume: 0.11,
    },
    {
      instrument: 'shaker',
      layer: 'noticed',
      pattern: ['..o...o...o...oo'],
      volume: 0.05,
    },
    // Chased: heavy drums, a growling bass, and brass stabs.
    {
      instrument: 'heavyBass',
      layer: 'chased',
      pattern: ['0..0..0.0..0.32.', '0..0..0.0..0.4.3', '0..0..0.0..0.32.', '0.0.0.0.3.3.2.4.'],
      octave: -1,
      volume: 0.2,
    },
    {
      instrument: 'bigKick',
      layer: 'chased',
      pattern: ['x..x..x.x..x..x.', 'x..x..x.x..x..x.', 'x..x..x.x..x..x.', 'x.x.x.x.x.x.x.xx'],
      volume: 0.5,
    },
    {
      instrument: 'bigSnare',
      layer: 'chased',
      pattern: ['....x..o....x...', '....x..o....x..o', '....x..o....x...', '....x.......x...'],
      volume: 0.2,
    },
    {
      instrument: 'tom',
      layer: 'chased',
      pattern: ['................', '................', '................', '........0.1.2233'],
      volume: 0.3,
    },
    {
      instrument: 'crash',
      layer: 'chased',
      pattern: ['x...............', '................', '................', '................'],
      volume: 0.09,
    },
    {
      instrument: 'hat',
      layer: 'chased',
      pattern: ['xoxoxoxoxoxoxoxo'],
      volume: 0.04,
    },
    {
      instrument: 'stab',
      layer: 'chased',
      pattern: ['x..........x....', '......x.........', 'x..........x....', 'x..x..x.........'],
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

/**
 * Downtown: late-night noir jazz in C minor that swings, a sneaky spy riff once you're noticed,
 * and a mechanical synth chase, as if the city itself is hunting you.
 */
export const CITY: Piece = {
  tempo: 100,
  swing: 0.6,
  key: 48,
  // Cm7, A flat major 7, Fm7, G7
  chords: [
    { root: 0, minor: true, seventh: 10 },
    { root: -4, minor: false, seventh: 11 },
    { root: 5, minor: true, seventh: 10 },
    { root: 7, minor: false, seventh: 10 },
  ],
  parts: [
    // Calm: a walking bass, brushes and electric piano.
    { instrument: 'walk', layer: 'calm', until: 'chased', pattern: ['0---5---1---2---', '0---2---3---7---', '0---1---2---5---', '0---1---2---7---'], octave: -1, volume: 0.24 },
    { instrument: 'brush', layer: 'calm', until: 'chased', pattern: ['..o.x.o...o.x.o.'], volume: 0.05 },
    { instrument: 'epiano', layer: 'calm', until: 'chased', pattern: ['x-----x---------', '..x-----........', 'x-----x---------', '......x---..x---'], volume: 0.045 },
    // Noticed: a creeping spy riff on a low twangy guitar, snaps and a ticking hi-hat.
    { instrument: 'twang', layer: 'noticed', pattern: ['a.a.b.c.b.a...g.', 'a.a.b.c.d.c.b...'], octave: 0, volume: 0.13 },
    { instrument: 'snap', layer: 'noticed', until: 'chased', pattern: ['....x.......x...'], volume: 0.12 },
    { instrument: 'hat', layer: 'noticed', until: 'chased', pattern: ['o.o.o.o.o.o.o.o.'], volume: 0.035 },
    // Chased: a pulsing synth bass, electronic drums, stabs and a rising alarm.
    { instrument: 'arp', layer: 'chased', straight: true, pattern: ['0303020303020302', '0303020303020403'], octave: -1, volume: 0.13 },
    { instrument: 'kick', layer: 'chased', straight: true, pattern: ['x...x...x...x.x.'], volume: 0.36 },
    { instrument: 'clap', layer: 'chased', straight: true, pattern: ['....x.......x...'], volume: 0.13 },
    { instrument: 'hat', layer: 'chased', straight: true, pattern: ['xoxoxoxoxoxoxoxo'], volume: 0.04 },
    { instrument: 'stab', layer: 'chased', straight: true, pattern: ['x.....x.....x...', 'x..x..x.........'], volume: 0.06 },
    { instrument: 'synth', layer: 'chased', straight: true, pattern: ['2-------3-------', '1-------2-------', '1-------2-------', '2---3---5---3---'], octave: 1, volume: 0.045 },
    { instrument: 'tom', layer: 'chased', straight: true, pattern: ['................', '................', '................', '........0.1.2233'], volume: 0.28 },
    { instrument: 'crash', layer: 'chased', straight: true, pattern: ['x...............', '................', '................', '................'], volume: 0.08 },
  ],
  lead: [
    [0, 7, 4],
    [4, 10, 4],
    [8, 12, 8],
    [16, 8, 6],
    [22, 7, 2],
    [24, 3, 8],
    [32, 5, 6],
    [38, 3, 2],
    [40, 0, 8],
    [48, -1, 4],
    [52, 2, 4],
    [56, 7, 8],
  ],
  leadEvery: 2,
  leadVolume: 0.06,
  leadOctave: 1,
};

/** On board the mothership: something is loose. D minor with a flat second that never settles, over a ticking clock. */
export const ABOARD: Piece = {
  tempo: 126,
  key: 50,
  // Dm, E flat, Dm, B flat
  chords: [
    { root: 0, minor: true },
    { root: 1, minor: false },
    { root: 0, minor: true },
    { root: -4, minor: false },
  ],
  parts: [
    // Calm: pads, a slow pulse from the engines, and a few cold stars.
    { instrument: 'pad', layer: 'calm', pattern: ['x---------------'], volume: 0.05 },
    { instrument: 'bass', layer: 'calm', until: 'noticed', pattern: ['0-------0-------'], octave: -1, volume: 0.2 },
    { instrument: 'star', layer: 'calm', until: 'chased', pattern: ['3.......2.......', '....1.......3...'], octave: 1, volume: 0.04 },
    // Noticed: somebody is out, and time is running.
    { instrument: 'hat', layer: 'noticed', pattern: ['x.o.x.o.x.o.x.o.'], volume: 0.045 },
    { instrument: 'arp', layer: 'noticed', pattern: ['0.0.3.0.2.0.1.0.', '0.0.3.0.2.0.3.2.'], octave: -1, volume: 0.13 },
    { instrument: 'kick', layer: 'noticed', until: 'chased', pattern: ['x.......x.......'], volume: 0.3 },
    { instrument: 'pluck', layer: 'noticed', until: 'chased', pattern: ['a.....b.....a...', 'b.....a.........'], volume: 0.07 },
    // Chased: an airlock is about to open.
    { instrument: 'heavyBass', layer: 'chased', pattern: ['0-0-..0-0-..0-0-', '0-0-..0-0-0-0-0-'], octave: -1, volume: 0.16 },
    { instrument: 'bigKick', layer: 'chased', pattern: ['x...x...x...x...'], volume: 0.34 },
    { instrument: 'bigSnare', layer: 'chased', pattern: ['....x.......x...', '....x.......x.oo'], volume: 0.15 },
    { instrument: 'stab', layer: 'chased', pattern: ['x..x....x..x....', 'x..x..x.x..x..x.'], volume: 0.055 },
    { instrument: 'tom', layer: 'chased', pattern: ['................', '............0123'], volume: 0.26 },
    { instrument: 'crash', layer: 'chased', pattern: ['x...............', '................', '................', '................'], volume: 0.07 },
  ],
  // The theremin of the desert's theme, but it keeps sliding off the note.
  lead: [
    [0, 0, 8],
    [8, 1, 8],
    [16, 7, 10],
    [26, 5, 6],
    [32, 3, 8],
    [40, 1, 8],
    [48, 0, 16],
  ],
  leadEvery: 2,
  leadVolume: 0.05,
  leadOctave: 1,
};

/** The tribute: a solemn procession with an organ, a little too sweet. Then the drums come in, and it was never about honor. */
export const TRIBUTE_PIECE: Piece = {
  tempo: 144,
  key: 48,
  // Cm, A flat, F minor, G: a hymn, until it isn't.
  chords: [
    { root: 0, minor: true },
    { root: -4, minor: false },
    { root: 5, minor: true },
    { root: 7, minor: false },
  ],
  parts: [
    { instrument: 'pad', layer: 'calm', pattern: ['x---------------'], volume: 0.05 },
    { instrument: 'organ', layer: 'calm', pattern: ['x-------x---x---', 'x-------x-------'], volume: 0.045 },
    { instrument: 'bass', layer: 'calm', until: 'noticed', pattern: ['0-------2-------'], octave: -1, volume: 0.18 },
    { instrument: 'star', layer: 'calm', until: 'noticed', pattern: ['....3.......2...', '....1.......3...'], octave: 1, volume: 0.035 },
    // The cage shuts: a heartbeat, and nothing sweet any more.
    { instrument: 'kick', layer: 'noticed', until: 'chased', pattern: ['x..x....x..x....'], volume: 0.36 },
    { instrument: 'arp', layer: 'noticed', pattern: ['0.0.2.0.3.0.2.0.', '0.0.2.0.3.0.1.2.'], octave: -1, volume: 0.12 },
    // The fight.
    { instrument: 'heavyBass', layer: 'chased', pattern: ['0-0-0-..0-0-0-0-', '0-0-0-..0-0-2-1-'], octave: -1, volume: 0.17 },
    { instrument: 'bigKick', layer: 'chased', pattern: ['x..x..x.x..x..x.'], volume: 0.34 },
    { instrument: 'bigSnare', layer: 'chased', pattern: ['....x.......x...', '....x.......x.oo'], volume: 0.16 },
    { instrument: 'hat', layer: 'chased', pattern: ['x.x.x.x.x.x.x.x.'], volume: 0.04 },
    { instrument: 'stab', layer: 'chased', pattern: ['x.....x...x.....', 'x.....x...x.x.x.'], volume: 0.06 },
    { instrument: 'tom', layer: 'chased', pattern: ['................', '........0.1.2.33'], volume: 0.26 },
    { instrument: 'crash', layer: 'chased', pattern: ['x...............', '................', '................', '................'], volume: 0.07 },
  ],
  // The main theme's first steps, upside down.
  lead: [
    [0, 12, 12],
    [12, 11, 4],
    [16, 8, 12],
    [28, 7, 4],
    [32, 5, 8],
    [40, 8, 8],
    [48, 7, 16],
  ],
  leadEvery: 2,
  leadVolume: 0.05,
  leadOctave: 0,
};

/** The desert's theremin tune at half speed: the game's main theme, which the opening plays. */
const THEME_SLOW = DESERT.lead.map(([start, semis, length]) => [start * 2, semis, length * 2] as const);

/**
 * The opening, above the Earth: slow and vast, no drums. A drone and starlight pads moving in strange steps,
 * the main theme on the theremin, and stars twinkling. It grows with each page of the hive's transmission.
 */
export const OPENING: Piece = {
  tempo: 70,
  key: 50,
  // Dm, B flat minor, E flat major 7, Dm, Gm, B flat minor, E flat, A
  chords: [
    { root: 0, minor: true },
    { root: -4, minor: true },
    { root: 1, minor: false, seventh: 11 },
    { root: 0, minor: true },
    { root: 5, minor: true },
    { root: -4, minor: true },
    { root: 1, minor: false },
    { root: 7, minor: false },
  ],
  parts: [
    // The first page: a drone and pads.
    { instrument: 'bass', layer: 'calm', pattern: ['0---------------'], octave: -2, volume: 0.16 },
    { instrument: 'pad', layer: 'calm', pattern: ['x---------------'], volume: 0.045 },
    // Further in: stars.
    { instrument: 'star', layer: 'noticed', pattern: ['3.....2.....1...', '..2.....3.....2.', '1.......3...2...', '....3.....1.....'], octave: 2, volume: 0.035 },
    // The last page: strings swell under it all.
    { instrument: 'fiddle', layer: 'chased', pattern: ['2---------------'], octave: 0, volume: 0.03 },
    { instrument: 'fiddle', layer: 'chased', pattern: ['1---------------'], octave: 0, volume: 0.025 },
    { instrument: 'organ', layer: 'chased', pattern: ['x---------------'], volume: 0.02 },
  ],
  lead: THEME_SLOW,
  leadEvery: 1,
  leadVolume: 0.06,
  leadOctave: 1,
};

/**
 * The race: one fast, driving piece, the same all the way. A pounding four-on-the-floor, an octave-bouncing synth bass,
 * brass stabs on the offbeats, a pluck arpeggio with its echo, and the main theme on the theremin twice round.
 */
export const RACE_PIECE: Piece = {
  tempo: 140,
  key: 50,
  // Dm, B flat, Gm, A, twice: the theme's own chords
  chords: [
    { root: 0, minor: true },
    { root: -4, minor: false },
    { root: 5, minor: true },
    { root: 7, minor: false },
    { root: 0, minor: true },
    { root: -4, minor: false },
    { root: 5, minor: true },
    { root: 7, minor: false },
  ],
  parts: [
    { instrument: 'bigKick', layer: 'calm', pattern: ['x...x...x...x...', 'x...x...x...x...', 'x...x...x...x...', 'x...x...x...x.x.'], volume: 0.36 },
    { instrument: 'bigSnare', layer: 'calm', pattern: ['....x.......x...', '....x.......x...', '....x.......x...', '....x.......x.xx'], volume: 0.15 },
    { instrument: 'clap', layer: 'calm', pattern: ['....x.......x...'], volume: 0.08 },
    { instrument: 'hat', layer: 'calm', pattern: ['xoxoxoxoxoxoxoxo'], volume: 0.035 },
    { instrument: 'arp', layer: 'calm', pattern: ['0303030303030303', '0303030303030303', '0303030303030303', '0303030302020404'], octave: -1, volume: 0.12 },
    { instrument: 'heavyBass', layer: 'calm', until: 'chased', pattern: ['0-------........', '0-------........', '0-------........', '0-------0---4---'], octave: -1, volume: 0.1 },
    { instrument: 'stab', layer: 'calm', pattern: ['..x...x...x..x..'], volume: 0.045 },
    { instrument: 'pluck', layer: 'calm', pattern: ['0123012301230123'], octave: 1, volume: 0.05 },
    { instrument: 'pad', layer: 'calm', pattern: ['x---------------'], volume: 0.03 },
    { instrument: 'tom', layer: 'calm', pattern: ['................', '................', '................', '................', '................', '................', '................', '........0.1.2233'], volume: 0.28 },
    { instrument: 'crash', layer: 'calm', until: 'chased', pattern: ['x...............', '................', '................', '................'], volume: 0.08 },
    // Past halfway: a busier snare, claps on every beat and a fast shaker.
    { instrument: 'clap', layer: 'noticed', pattern: ['x...x...x...x...'], volume: 0.07 },
    { instrument: 'shaker', layer: 'noticed', pattern: ['oxoxoxoxoxoxoxox'], volume: 0.04 },
    { instrument: 'snare', layer: 'noticed', pattern: ['..o...o...o...o.'], volume: 0.1 },
    // The final stretch: the key goes up a step, the bass drives in eighths, crashes every two bars, an organ, a snare roll.
    { instrument: 'heavyBass', layer: 'chased', pattern: ['0.0.0.0.0.0.0.0.', '0.0.0.0.0.0.0.0.', '0.0.0.0.0.0.0.0.', '0.0.0.0.3.3.4.4.'], octave: -1, volume: 0.12 },
    { instrument: 'crash', layer: 'chased', pattern: ['x...............', '................'], volume: 0.08 },
    { instrument: 'organ', layer: 'chased', pattern: ['x---------------'], volume: 0.02 },
    { instrument: 'bigSnare', layer: 'chased', pattern: ['................', '................', '................', '................', '................', '................', '................', '........xxxxxxxx'], volume: 0.1 },
  ],
  raise: [0, 0, 2],
  lead: [...DESERT.lead, ...DESERT.lead.map(([start, semis, length]) => [start + 64, semis, length] as const)],
  leadEvery: 1,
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
  /** On board the mothership it is `chased` once only this many more may get away. */
  fewToSpare: 5,
  /** The pluck's echo, in steps, and how much of it comes back. */
  echoSteps: 3,
  echoFeedback: 0.35,
  echoLevel: 0.45,
} as const;
