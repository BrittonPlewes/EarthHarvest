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

/** The notes of a chord a digit picks: root, third, fifth, root an octave up, fifth below. */
function chordNote(chord: Chord, digit: number): number {
  const third = chord.minor ? 3 : 4;
  return chord.root + ([0, third, 7, 12, -5][digit] ?? 0);
}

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
    // Brass hits: `midi` is the chord's root, and the chord is filled in by the caller.
    stab: () => undefined,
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
    if (instrument === 'pluck') {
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
    for (const n of [0, chord.minor ? 3 : 4, 7, 12]) {
      for (const detune of [-7, 7]) {
        const o = tone(ctx, 'sawtooth', hz(piece.key + chord.root + n), at, sec + 0.45);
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
        const o = tone(ctx, 'sawtooth', hz(piece.key + chord.root + n), at, 0.45);
        o.detune.value = detune;
        o.connect(shade);
      }
    }
  };

  const bars = piece.chords.length;
  const loopSteps = bars * 16;
  let step = 0;
  let next = 0;
  let playing = false;
  let intensity: Intensity = 0;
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

  const schedule = (at: number, s: number): void => {
    const barInLoop = Math.floor(s / 16) % bars;
    const inBar = s % 16;
    const chord = piece.chords[barInLoop]!;
    if (inBar === 0) applyLayers(at, MUSIC.fadeBars * stepSec * 16);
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
      if (part.instrument === 'pad') return pad(at, chord, length * stepSec, part.volume);
      if (part.instrument === 'stab') return stab(at, chord, ch === 'o' ? part.volume * 0.5 : part.volume);
      if (part.instrument === 'tom') return play.tom(at, Number(ch), 0, part.volume);
      const digit = Number(ch);
      const midi = piece.key + octave + (Number.isNaN(digit) ? 0 : chordNote(chord, digit));
      const loud = ch === 'o' ? part.volume * 0.5 : part.volume;
      play[part.instrument](at, midi, length * stepSec, loud);
    });
    // The theremin, every few loops.
    const loop = Math.floor(s / loopSteps);
    if (loop % piece.leadEvery === 0) {
      const inLoop = s % loopSteps;
      for (const [start, semis, length] of piece.lead) {
        if (start === inLoop) theremin.note(at, piece.key + piece.leadOctave * 12 + semis, length * stepSec, piece.leadVolume);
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
