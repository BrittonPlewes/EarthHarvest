import { LAYERS, MUSIC, type Chord, type Instrument, type Layer, type Piece } from '../config/music';
import { around, envelope, filter, gain, noiseBurst, osc, tone } from './nodes';

/**
 * Plays a `Piece` (src/config/music.ts): a step sequencer that schedules notes a little ahead of time,
 * with each layer faded in or out on a bar line. Call `update()` every frame.
 */

const hz = (midi: number): number => 440 * 2 ** ((midi - 69) / 12);

/** A soft clipping curve, for the growling bass. */
const GROWL = (() => {
  const curve = new Float32Array(1024);
  for (let i = 0; i < curve.length; i++) curve[i] = Math.tanh(((i / (curve.length - 1)) * 2 - 1) * 4);
  return curve;
})();
const LOOKAHEAD = 0.25;

/**
 * The note a digit picks from the bar's chord: 0 root, 1 third, 2 fifth, 3 root an octave up, 4 fifth below,
 * and for walking lines 5 the second, 6 the fourth, 7 the note just below the root, 8 the seventh.
 */
function chordNote(chord: Chord, digit: number): number {
  const third = chord.minor ? 3 : 4;
  return chord.root + ([0, third, 7, 12, -5, 2, 5, -1, chord.seventh ?? 10][digit] ?? 0);
}
/** The notes a chord instrument plays: the triad, and the seventh if the chord has one. */
const chordTones = (chord: Chord): number[] => [0, chord.minor ? 3 : 4, 7, ...(chord.seventh !== undefined ? [chord.seventh] : [])];
/** A letter is a note by itself, whatever the chord: `a` the key note, `b` a semitone up, ... `l` eleven up. */
const letterNote = (ch: string): number | null => (ch >= 'a' && ch <= 'l' ? ch.charCodeAt(0) - 97 : null);

type Play = (at: number, midi: number, sec: number, loud: number) => void;

function instruments(ctx: AudioContext, outs: (instrument: Instrument) => AudioNode): Record<Instrument, Play> {
  return {
    bass: (at, midi, sec, loud) => {
      const f = hz(midi);
      const body = tone(ctx, 'triangle', f, at, sec);
      const edge = tone(ctx, 'sawtooth', f, at, sec);
      const shade = filter(ctx, 'lowpass', f * 4, 2);
      shade.frequency.setValueAtTime(f * 6, at);
      shade.frequency.exponentialRampToValueAtTime(f * 2, at + Math.min(sec, 0.3));
      const level = envelope(ctx, at, loud, 0.01, sec * 0.95);
      body.connect(level);
      edge.connect(gain(ctx, 0.35)).connect(shade).connect(level);
      level.connect(outs('bass'));
    },
    // Imposing: a distorted saw with a sub an octave below, its growl opening up on each note.
    heavyBass: (at, midi, sec, loud) => {
      const f = hz(midi);
      const level = envelope(ctx, at, loud, 0.005, Math.max(0.12, sec * 0.9));
      const growl = ctx.createWaveShaper();
      growl.curve = GROWL;
      const shade = filter(ctx, 'lowpass', f * 3, 4);
      shade.frequency.setValueAtTime(f * 9, at);
      shade.frequency.exponentialRampToValueAtTime(f * 2.5, at + 0.18);
      for (const detune of [-8, 8]) {
        const o = tone(ctx, 'sawtooth', f, at, sec);
        o.detune.value = detune;
        o.connect(growl);
      }
      growl.connect(shade).connect(gain(ctx, 0.5)).connect(level);
      tone(ctx, 'sine', f / 2, at, sec).connect(level);
      level.connect(outs('heavyBass'));
    },
    // A twangy plucked string: bright attack, a little bend down into the note.
    pluck: (at, midi, sec, loud) => {
      const f = hz(midi);
      const o = tone(ctx, 'sawtooth', f * 1.03, at, 0.5);
      o.frequency.exponentialRampToValueAtTime(f, at + 0.04);
      const shade = filter(ctx, 'lowpass', f * 8, 3);
      shade.frequency.setValueAtTime(f * 10, at);
      shade.frequency.exponentialRampToValueAtTime(f * 1.5, at + 0.35);
      o.connect(shade).connect(envelope(ctx, at, loud, 0.003, Math.min(0.45, sec + 0.25))).connect(outs('pluck'));
    },
    // A soft, slowly breathing chord pad; `midi` is the chord's root and the other notes are added here.
    pad: () => undefined,
    kick: (at, _midi, _sec, loud) => {
      const o = tone(ctx, 'sine', 140, at, 0.35);
      o.frequency.exponentialRampToValueAtTime(42, at + 0.25);
      o.connect(envelope(ctx, at, loud, 0.002, 0.3)).connect(outs('kick'));
    },
    // A boomy kick with a click on top.
    bigKick: (at, _midi, _sec, loud) => {
      const o = tone(ctx, 'sine', 170, at, 0.55);
      o.frequency.exponentialRampToValueAtTime(38, at + 0.35);
      o.connect(envelope(ctx, at, loud, 0.002, 0.5)).connect(outs('bigKick'));
      const click = noiseBurst(ctx, at, 0.02);
      click.connect(filter(ctx, 'highpass', 2500)).connect(envelope(ctx, at, loud * 0.5, 0.001, 0.015)).connect(outs('bigKick'));
    },
    // A fat snare with a long, roomy tail.
    bigSnare: (at, _midi, _sec, loud) => {
      const n = noiseBurst(ctx, at, 0.5);
      n.connect(filter(ctx, 'bandpass', 1800, 0.6)).connect(envelope(ctx, at, loud * 3, 0.002, 0.4)).connect(outs('bigSnare'));
      const body = tone(ctx, 'triangle', 180, at, 0.15);
      body.frequency.exponentialRampToValueAtTime(120, at + 0.12);
      body.connect(envelope(ctx, at, loud * 1.5, 0.002, 0.13)).connect(outs('bigSnare'));
    },
    // Toms: `midi` is which drum, 0 the highest.
    tom: (at, drum, _sec, loud) => {
      const f = 210 / 1.25 ** drum;
      const o = tone(ctx, 'sine', f * 1.5, at, 0.4);
      o.frequency.exponentialRampToValueAtTime(f, at + 0.06);
      o.connect(envelope(ctx, at, loud, 0.002, 0.35)).connect(outs('tom'));
      const skin = noiseBurst(ctx, at, 0.05);
      skin.connect(filter(ctx, 'lowpass', 1500)).connect(envelope(ctx, at, loud * 0.4, 0.001, 0.04)).connect(outs('tom'));
    },
    crash: (at, _midi, _sec, loud) => {
      const n = noiseBurst(ctx, at, 2);
      n.connect(filter(ctx, 'highpass', 4500, 0.5)).connect(envelope(ctx, at, loud * 3, 0.003, 1.8)).connect(outs('crash'));
    },
    // Brass hits, organ chords and strums: the chord is filled in by the caller.
    stab: () => undefined,
    organ: () => undefined,
    epiano: () => undefined,
    chick: () => undefined,
    // A banjo: a bright, short, nasal pluck.
    banjo: (at, midi, _sec, loud) => {
      const f = hz(midi);
      const o = tone(ctx, 'square', f, at, 0.3);
      const head = filter(ctx, 'bandpass', 2400, 1.2);
      const shade = filter(ctx, 'lowpass', f * 12, 1);
      shade.frequency.setValueAtTime(f * 14, at);
      shade.frequency.exponentialRampToValueAtTime(f * 2, at + 0.2);
      const level = envelope(ctx, at, loud, 0.002, 0.22);
      o.connect(shade).connect(level);
      o.connect(head).connect(gain(ctx, 0.6)).connect(level);
      level.connect(outs('banjo'));
    },
    // A fiddle: bowed, with vibrato that swells; long notes become a drone.
    fiddle: (at, midi, sec, loud) => {
      const f = hz(midi);
      const level = gain(ctx, 0);
      level.gain.setValueAtTime(0, at);
      level.gain.linearRampToValueAtTime(loud, at + Math.min(0.12, sec * 0.3));
      level.gain.setValueAtTime(loud, at + Math.max(0.05, sec - 0.08));
      level.gain.linearRampToValueAtTime(0, at + sec + 0.12);
      const body = filter(ctx, 'bandpass', 1100, 0.8);
      const shade = filter(ctx, 'lowpass', 4000, 0.7);
      const vib = tone(ctx, 'sine', 5.8, at, sec + 0.15);
      const vibDepth = gain(ctx, 0);
      vibDepth.gain.setValueAtTime(0, at);
      vibDepth.gain.linearRampToValueAtTime(f * 0.012, at + Math.min(0.5, sec));
      vib.connect(vibDepth);
      for (const detune of [-5, 5]) {
        const o = tone(ctx, 'sawtooth', f, at, sec + 0.15);
        o.detune.value = detune;
        vibDepth.connect(o.frequency);
        o.connect(body);
        o.connect(shade);
      }
      body.connect(gain(ctx, 1.5)).connect(level);
      shade.connect(gain(ctx, 0.4)).connect(level);
      level.connect(outs('fiddle'));
    },
    // An upright bass: a round, plucked note that fades quickly.
    walk: (at, midi, sec, loud) => {
      const f = hz(midi);
      const level = envelope(ctx, at, loud, 0.008, Math.min(0.9, sec * 0.95));
      tone(ctx, 'sine', f, at, sec).connect(level);
      tone(ctx, 'triangle', f * 2, at, 0.25).connect(envelope(ctx, at, 0.35, 0.004, 0.2)).connect(level);
      noiseBurst(ctx, at, 0.03).connect(filter(ctx, 'lowpass', 900)).connect(envelope(ctx, at, 0.4, 0.002, 0.025)).connect(level);
      level.connect(outs('walk'));
    },
    // Brushes on a snare: a soft swish.
    brush: (at, _midi, _sec, loud) => {
      noiseBurst(ctx, at, 0.25).connect(filter(ctx, 'bandpass', 3500, 0.7)).connect(envelope(ctx, at, loud * 3, 0.03, 0.2)).connect(outs('brush'));
    },
    // A low guitar through a tremolo amp, played sneakily short.
    twang: (at, midi, sec, loud) => {
      const f = hz(midi);
      const o = tone(ctx, 'sawtooth', f, at, 0.6);
      const shade = filter(ctx, 'lowpass', f * 6, 2);
      shade.frequency.setValueAtTime(f * 9, at);
      shade.frequency.exponentialRampToValueAtTime(f * 2, at + 0.3);
      const trem = gain(ctx, 0.7);
      tone(ctx, 'sine', 6.5, at, 0.6).connect(gain(ctx, 0.3)).connect(trem.gain);
      o.connect(shade).connect(trem).connect(envelope(ctx, at, loud, 0.004, Math.min(0.5, sec + 0.3))).connect(outs('twang'));
    },
    snap: (at, _midi, _sec, loud) => {
      noiseBurst(ctx, at, 0.03).connect(filter(ctx, 'bandpass', 2600, 3)).connect(envelope(ctx, at, loud * 4, 0.001, 0.025)).connect(outs('snap'));
      tone(ctx, 'sine', 1900, at, 0.02).connect(envelope(ctx, at, loud * 0.5, 0.001, 0.015)).connect(outs('snap'));
    },
    // A synth bass that pulses: each note's filter snaps open and shut.
    arp: (at, midi, _sec, loud) => {
      const f = hz(midi);
      const shade = filter(ctx, 'lowpass', f * 2, 6);
      shade.frequency.setValueAtTime(f * 12, at);
      shade.frequency.exponentialRampToValueAtTime(f * 1.5, at + 0.12);
      for (const detune of [-6, 6]) {
        const o = tone(ctx, 'sawtooth', f, at, 0.16);
        o.detune.value = detune;
        o.connect(shade);
      }
      shade.connect(envelope(ctx, at, loud, 0.003, 0.14)).connect(outs('arp'));
    },
    // The alarm: a bright synth that leans up into each note.
    synth: (at, midi, sec, loud) => {
      const f = hz(midi);
      const level = gain(ctx, 0);
      level.gain.setValueAtTime(0, at);
      level.gain.linearRampToValueAtTime(loud, at + 0.03);
      level.gain.setValueAtTime(loud, at + Math.max(0.05, sec - 0.05));
      level.gain.linearRampToValueAtTime(0, at + sec + 0.05);
      const shade = filter(ctx, 'lowpass', 2800, 3);
      for (const [type, mult] of [['square', 1], ['sawtooth', 1.005]] as const) {
        const o = tone(ctx, type, f * 0.94 * mult, at, sec + 0.1);
        o.frequency.exponentialRampToValueAtTime(f * mult, at + 0.08);
        tone(ctx, 'sine', 6, at, sec + 0.1).connect(gain(ctx, f * 0.01)).connect(o.frequency);
        o.connect(shade);
      }
      shade.connect(level).connect(outs('synth'));
    },
    // A star: a soft glassy chime that rings on into the echo.
    star: (at, midi, _sec, loud) => {
      const f = hz(midi);
      const level = envelope(ctx, at, loud, 0.005, 1.6);
      tone(ctx, 'sine', f, at, 1.7).connect(level);
      tone(ctx, 'sine', f * 2.756, at, 0.6).connect(envelope(ctx, at, 0.3, 0.003, 0.5)).connect(level);
      level.connect(outs('star'));
    },
    // A thimble raked down a washboard.
    washboard: (at, _midi, _sec, loud) => {
      for (let k = 0; k < 4; k++) {
        const t = at + k * 0.013;
        noiseBurst(ctx, t, 0.012).connect(filter(ctx, 'bandpass', 4200 - k * 300, 2)).connect(envelope(ctx, t, loud * 3, 0.001, 0.01)).connect(outs('washboard'));
      }
    },
    clap: (at, _midi, _sec, loud) => {
      for (const [k, dt] of [0, 0.011, 0.022].entries()) {
        const t = at + dt;
        noiseBurst(ctx, t, k === 2 ? 0.15 : 0.012)
          .connect(filter(ctx, 'bandpass', 1400, 1))
          .connect(envelope(ctx, t, loud * 3, 0.001, k === 2 ? 0.13 : 0.01))
          .connect(outs('clap'));
      }
    },
    snare: (at, _midi, _sec, loud) => {
      const n = noiseBurst(ctx, at, 0.2);
      n.connect(filter(ctx, 'bandpass', 2200, 0.8)).connect(envelope(ctx, at, loud * 2.5, 0.002, 0.16)).connect(outs('snare'));
      const body = tone(ctx, 'triangle', 190, at, 0.1);
      body.connect(envelope(ctx, at, loud, 0.002, 0.08)).connect(outs('snare'));
    },
    hat: (at, _midi, _sec, loud) => {
      const n = noiseBurst(ctx, at, 0.05);
      n.connect(filter(ctx, 'highpass', 7500)).connect(envelope(ctx, at, loud * 2, 0.001, 0.04)).connect(outs('hat'));
    },
    shaker: (at, _midi, _sec, loud) => {
      const n = noiseBurst(ctx, at, 0.1);
      n.connect(filter(ctx, 'bandpass', 5500, 1.5)).connect(envelope(ctx, at, loud * 3, 0.02, 0.07)).connect(outs('shaker'));
    },
  };
}

/** The theremin: one voice that glides from note to note, its vibrato swelling as a note is held. */
function createTheremin(ctx: AudioContext, out: AudioNode) {
  const o = osc(ctx, 'sine', 440);
  const edge = osc(ctx, 'triangle', 440);
  const vib = osc(ctx, 'sine', 5.6);
  const vibDepth = gain(ctx, 0);
  vib.connect(vibDepth);
  vibDepth.connect(o.frequency);
  vibDepth.connect(edge.frequency);
  const level = gain(ctx, 0);
  o.connect(level);
  edge.connect(gain(ctx, 0.25)).connect(level);
  level.connect(out);
  return {
    note(at: number, midi: number, sec: number, loud: number): void {
      const f = hz(midi);
      for (const p of [o.frequency, edge.frequency]) p.setTargetAtTime(f, at, 0.035);
      vibDepth.gain.setTargetAtTime(0, at, 0.02);
      vibDepth.gain.setTargetAtTime(f * 0.018, at + 0.15, 0.25);
      level.gain.setTargetAtTime(loud, at, 0.04);
      level.gain.setTargetAtTime(0, at + sec - 0.04, 0.06);
    },
    hush(at: number): void {
      level.gain.cancelScheduledValues(at);
      level.gain.setTargetAtTime(0, at, 0.1);
    },
  };
}

/** How intense the music is: 0 calm, 1 noticed, 2 chased. */
export type Intensity = 0 | 1 | 2;

export function createMusic(ctx: AudioContext, out: AudioNode, piece: Piece) {
  const master = gain(ctx, 0);
  master.connect(out);
  // One gain per part, so parts of a layer can come and go.
  const levels = piece.parts.map(() => {
    const g = gain(ctx, 0);
    g.connect(master);
    return g;
  });
  const leadLevel = gain(ctx, 1);
  leadLevel.connect(master);
  // The pluck's western echo.
  const stepSec = 60 / piece.tempo / 4;
  const echo = ctx.createDelay(2);
  echo.delayTime.value = stepSec * MUSIC.echoSteps;
  const feedback = gain(ctx, MUSIC.echoFeedback);
  const echoOut = gain(ctx, MUSIC.echoLevel);
  echo.connect(feedback).connect(echo);
  echo.connect(echoOut).connect(master);

  let current = -1; // index of the part being scheduled
  const outs = (instrument: Instrument): AudioNode => {
    const g = levels[current]!;
    if (instrument === 'pluck' || instrument === 'star') {
      // Also into the echo, once per note.
      const tap = gain(ctx, 1);
      tap.connect(g);
      tap.connect(echo);
      return tap;
    }
    return g;
  };
  const play = instruments(ctx, outs);
  const theremin = createTheremin(ctx, leadLevel);

  const pad = (at: number, chord: Chord, sec: number, loud: number): void => {
    const shade = filter(ctx, 'lowpass', 900, 0.5);
    const level = gain(ctx, 0);
    level.gain.setValueAtTime(0, at);
    level.gain.linearRampToValueAtTime(loud, at + sec * 0.35);
    level.gain.linearRampToValueAtTime(loud * 0.7, at + sec * 0.8);
    level.gain.linearRampToValueAtTime(0, at + sec + 0.4);
    shade.connect(level).connect(levels[current]!);
    for (const n of [...chordTones(chord), 12]) {
      for (const detune of [-7, 7]) {
        const o = tone(ctx, 'sawtooth', hz(key + chord.root + n), at, sec + 0.45);
        o.detune.value = detune + around(-2, 2);
        o.connect(shade);
      }
    }
  };

  /** A short, punchy brass chord that swells and is cut off. */
  const stab = (at: number, chord: Chord, loud: number): void => {
    const shade = filter(ctx, 'lowpass', 600, 2);
    shade.frequency.setValueAtTime(500, at);
    shade.frequency.exponentialRampToValueAtTime(3000, at + 0.05);
    shade.frequency.exponentialRampToValueAtTime(700, at + 0.35);
    shade.connect(envelope(ctx, at, loud, 0.015, 0.4)).connect(levels[current]!);
    for (const n of [-12, 0, chord.minor ? 3 : 4, 7]) {
      for (const detune of [-10, 10]) {
        const o = tone(ctx, 'sawtooth', hz(key + chord.root + n), at, 0.45);
        o.detune.value = detune;
        o.connect(shade);
      }
    }
  };

  /** A church-ish organ chord, with a slow wobble like a rotating speaker. */
  const organ = (at: number, chord: Chord, sec: number, loud: number): void => {
    const level = gain(ctx, 0);
    level.gain.setValueAtTime(0, at);
    level.gain.linearRampToValueAtTime(loud, at + 0.25);
    level.gain.setValueAtTime(loud, at + sec - 0.1);
    level.gain.linearRampToValueAtTime(0, at + sec + 0.3);
    const wobble = tone(ctx, 'sine', 5.5, at, sec + 0.35);
    const trem = gain(ctx, 0.85);
    wobble.connect(gain(ctx, 0.15)).connect(trem.gain);
    trem.connect(level).connect(levels[current]!);
    for (const n of chordTones(chord)) {
      for (const [mult, share] of [[1, 1], [2, 0.45], [3, 0.2]] as const) {
        tone(ctx, 'sine', hz(key + chord.root + n) * mult, at, sec + 0.35).connect(gain(ctx, share)).connect(trem);
      }
    }
  };
  /** The "chick" of a boom-chick: a short, muted strum of the chord. */
  const chick = (at: number, chord: Chord, loud: number): void => {
    const shade = filter(ctx, 'lowpass', 1800, 0.7);
    shade.connect(envelope(ctx, at, loud, 0.005, 0.1)).connect(levels[current]!);
    [0, chord.minor ? 3 : 4, 7, 12].forEach((n, k) => {
      const t = at + k * 0.008;
      tone(ctx, 'triangle', hz(key + 12 + chord.root + n), t, 0.14).connect(shade);
    });
  };

  const bars = piece.chords.length;
  const perBar = piece.stepsPerBar ?? 16;
  const loopSteps = bars * perBar;
  let step = 0;
  let next = 0;
  let playing = false;
  let intensity: Intensity = 0;
  /** The key, raised at a bar line when the piece asks for it at this intensity. */
  let key = piece.key;
  const on = (layer: Layer, until: Layer | undefined, level: Intensity): boolean =>
    LAYERS.indexOf(layer) <= level && (until === undefined || LAYERS.indexOf(until) > level);

  /** Each part fades to where `intensity` wants it, starting at `at`. */
  const applyLayers = (at: number, sec: number): void => {
    piece.parts.forEach((part, i) => {
      const target = on(part.layer, part.until, intensity) ? 1 : 0;
      const g = levels[i]!.gain;
      g.cancelScheduledValues(at);
      g.setTargetAtTime(target, at, sec / 3);
    });
  };

  /** An electric piano chord: soft bell-like tines with a slow tremolo, voiced in the middle. */
  const epiano = (at: number, chord: Chord, sec: number, loud: number): void => {
    const level = envelope(ctx, at, loud, 0.005, Math.max(0.4, sec * 1.3));
    const trem = gain(ctx, 0.8);
    tone(ctx, 'sine', 4.5, at, sec * 1.5).connect(gain(ctx, 0.2)).connect(trem.gain);
    trem.connect(level).connect(levels[current]!);
    for (const n of chordTones(chord)) {
      const f = hz(key + 12 + chord.root + (n > 9 ? n - 12 : n));
      tone(ctx, 'sine', f, at, sec * 1.5).connect(trem);
      // The tine: a quick bright partial on top.
      tone(ctx, 'sine', f * 7, at, 0.2).connect(envelope(ctx, at, 0.12, 0.002, 0.15)).connect(trem);
    }
  };

  const schedule = (at: number, s: number): void => {
    const barInLoop = Math.floor(s / perBar) % bars;
    const inBar = s % perBar;
    const chord = piece.chords[barInLoop]!;
    if (inBar === 0) {
      applyLayers(at, MUSIC.fadeBars * stepSec * perBar);
      key = piece.key + (piece.raise?.[intensity] ?? 0);
    }
    piece.parts.forEach((part, i) => {
      // Parts that can't be heard now, or after the next change, are left out.
      if (!on(part.layer, part.until, intensity) && levels[i]!.gain.value < 0.01) return;
      const pattern = part.pattern[barInLoop % part.pattern.length]!;
      const ch = pattern[inBar] ?? '.';
      if (ch === '.' || ch === '-') return;
      let length = 1;
      while (pattern[inBar + length] === '-') length++;
      current = i;
      const octave = (part.octave ?? 0) * 12;
      // Swing: the second eighth of each beat comes late.
      const when = at + (piece.swing && !part.straight && inBar % 4 === 2 ? piece.swing * stepSec : 0);
      if (part.instrument === 'pad') return pad(when, chord, length * stepSec, part.volume);
      if (part.instrument === 'stab') return stab(when, chord, ch === 'o' ? part.volume * 0.5 : part.volume);
      if (part.instrument === 'organ') return organ(when, chord, length * stepSec, part.volume);
      if (part.instrument === 'epiano') return epiano(when, chord, length * stepSec, part.volume);
      if (part.instrument === 'chick') return chick(when, chord, ch === 'o' ? part.volume * 0.5 : part.volume);
      if (part.instrument === 'tom') return play.tom(when, Number(ch), 0, part.volume);
      const digit = Number(ch);
      const letter = letterNote(ch);
      const midi = key + octave + (letter ?? (Number.isNaN(digit) ? 0 : chordNote(chord, digit)));
      const loud = ch === 'o' ? part.volume * 0.5 : part.volume;
      play[part.instrument](when, midi, length * stepSec, loud);
    });
    // The theremin, every few loops.
    const loop = Math.floor(s / loopSteps);
    if (loop % piece.leadEvery === 0) {
      const inLoop = s % loopSteps;
      for (const [start, semis, length] of piece.lead) {
        if (start === inLoop) theremin.note(at, key + piece.leadOctave * 12 + semis, length * stepSec, piece.leadVolume);
      }
    }
  };

  return {
    get intensity(): Intensity {
      return intensity;
    },
    /** Starts from the top, or stops (fading out over a second or so). */
    play(on: boolean): void {
      if (on === playing) return;
      playing = on;
      const now = ctx.currentTime;
      master.gain.cancelScheduledValues(now);
      master.gain.setTargetAtTime(on ? 1 : 0, now, on ? 0.05 : 0.5);
      if (on) {
        step = 0;
        next = now + 0.1;
        applyLayers(next, 0.05);
      } else theremin.hush(now);
    },
    /** Takes effect on the next bar line. */
    setIntensity(level: Intensity): void {
      intensity = level;
    },
    update(): void {
      if (!playing) return;
      // After a stall (a hidden tab), skip ahead rather than play a burst of catch-up notes.
      if (next < ctx.currentTime - 0.1) next = ctx.currentTime + 0.05;
      while (next < ctx.currentTime + LOOKAHEAD) {
        schedule(next, step);
        step++;
        next += stepSec;
      }
    },
  };
}
