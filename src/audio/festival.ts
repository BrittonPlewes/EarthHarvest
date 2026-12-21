import { tuning } from './engine';
import { around, envelope, filter, gain, glide, noiseBuffer, tone } from './nodes';

/** Steps of a bar, in sixteenths. */
const STEPS = 16;
const LOOKAHEAD = 0.25;
/** A minor, F, C, G: the bass root of each bar, in semitones above A. */
const ROOTS = [0, -4, 3, -2];
/** Chords on top, as semitones above A. */
const CHORDS = [[0, 3, 7], [-4, 0, 3], [3, 7, 10], [-2, 2, 5]];
/** Where the bass plays in a bar: on the offbeats, house style. */
const BASS = 'x.x.x.x.x.x.x.x.'.split('').map((c, i) => (c === 'x' && i % 4 !== 0 ? 1 : 0));

/** A crowd cheering: a roar that swells and fades, and a few voices whooping on top. */
function crowdCheer(ctx: AudioContext, out: AudioNode, hiss: (at: number, sec: number) => AudioNode, at: number, loud: number, size: number): void {
  hiss(at, 3).connect(filter(ctx, 'bandpass', 1100, 0.6)).connect(envelope(ctx, at, loud, 0.5, 2.4)).connect(out);
  const voices = Math.round(3 + size * 4);
  for (let i = 0; i < voices; i++) {
    const when = at + around(0, 1.2);
    const pitch = around(420, 900);
    const o = tone(ctx, 'triangle', pitch, when, 0.8);
    o.frequency.linearRampToValueAtTime(pitch * around(1.3, 1.7), when + 0.25);
    o.frequency.exponentialRampToValueAtTime(pitch * 0.8, when + 0.75);
    const side = ctx.createStereoPanner();
    side.pan.value = around(-0.6, 0.6);
    o.connect(filter(ctx, 'bandpass', pitch * 2, 2)).connect(envelope(ctx, when, loud * 0.5, 0.05, 0.7)).connect(side).connect(out);
  }
}

/** Noise that can be started anywhere in one shared buffer. */
function hisser(ctx: AudioContext): (at: number, sec: number) => AudioBufferSourceNode {
  const noise = noiseBuffer(ctx);
  return (at, sec) => {
    const n = ctx.createBufferSource();
    n.buffer = noise;
    n.loop = true;
    n.start(at, Math.random() * 1.5);
    n.stop(at + sec + 0.05);
    return n;
  };
}

/**
 * A crowd in the stands, like at the rodeo: a steady murmur that carries, and cheers now and then.
 * Set every frame.
 */
export function createCrowd(ctx: AudioContext, out: AudioNode) {
  const t = () => tuning.crowd;
  const level = gain(ctx, 0);
  const pan = ctx.createStereoPanner();
  level.connect(pan).connect(out);
  const hiss = hisser(ctx);
  // The murmur: voices blurred together, rising and falling.
  const murmur = ctx.createBufferSource();
  murmur.buffer = noiseBuffer(ctx);
  murmur.loop = true;
  const swell = gain(ctx, 0.7);
  const wave = ctx.createOscillator();
  wave.frequency.value = 0.23;
  wave.connect(gain(ctx, 0.3)).connect(swell.gain);
  murmur.connect(filter(ctx, 'bandpass', 520, 0.9)).connect(filter(ctx, 'lowpass', 1400)).connect(swell).connect(level);
  murmur.start();
  wave.start();
  let playing = false;
  let cheerAt = 0;
  return {
    set(on: boolean, near: number, side: number): void {
      const c = t();
      const now = ctx.currentTime;
      if (on && !playing) cheerAt = now + around(c.cheerGap * 0.3, c.cheerGap);
      playing = on;
      glide(level.gain, on ? c.volume * Math.max(0, near) ** 1.5 : 0, ctx, 0.4);
      glide(pan.pan, Math.max(-1, Math.min(1, side)) * 0.7, ctx, 0.3);
      if (on && now >= cheerAt) {
        const size = around(0.3, 0.8);
        crowdCheer(ctx, level, hiss, now + 0.05, c.cheer * size, size);
        cheerAt = now + around(c.cheerGap * 0.5, c.cheerGap * 1.5);
      }
    },
    cheer(): void {
      if (playing) crowdCheer(ctx, level, hiss, ctx.currentTime + 0.05, t().cheer, 1);
    },
  };
}

type Vowel = readonly [number, number, number];
const VOWELS: readonly Vowel[] = [[800, 1150, 2900], [450, 800, 2830], [400, 2000, 2550], [270, 2140, 2950], [325, 700, 2530]];

/** A voice: `source` through three formant filters, into `out`. */
function mouth(ctx: AudioContext, source: AudioNode, out: AudioNode, vowel: Vowel): void {
  vowel.forEach((hz, i) => {
    const f = filter(ctx, 'bandpass', hz, i === 0 ? 6 : 9);
    source.connect(f).connect(gain(ctx, [4, 2.4, 1][i]!)).connect(out);
  });
}

/** Squashes a signal hard, like a cheap loudspeaker. */
function crunch(ctx: AudioContext, amount: number): WaveShaperNode {
  const shaper = ctx.createWaveShaper();
  const curve = new Float32Array(1024);
  for (let i = 0; i < curve.length; i++) {
    const x = (i / (curve.length - 1)) * 2 - 1;
    curve[i] = Math.tanh(x * amount) / Math.tanh(amount);
  }
  shaper.curve = curve;
  return shaper;
}

/**
 * A protest: a crowd murmuring, someone on a megaphone, and the crowd answering with a chant ("no more! no more!"), now and then a cheer.
 * Set every frame. Without a speaker there is only the murmur.
 */
export function createRally(ctx: AudioContext, out: AudioNode) {
  const t = () => tuning.rally;
  const level = gain(ctx, 0);
  const pan = ctx.createStereoPanner();
  level.connect(pan).connect(out);
  const hiss = hisser(ctx);
  const murmur = ctx.createBufferSource();
  murmur.buffer = noiseBuffer(ctx);
  murmur.loop = true;
  const swell = gain(ctx, 0.6);
  const wave = ctx.createOscillator();
  wave.frequency.value = 0.31;
  wave.connect(gain(ctx, 0.25)).connect(swell.gain);
  murmur.connect(filter(ctx, 'bandpass', 480, 0.9)).connect(filter(ctx, 'lowpass', 1300)).connect(swell).connect(gain(ctx, 0.6)).connect(level);
  murmur.start();
  wave.start();
  // The megaphone: tinny and crunchy.
  const horn = gain(ctx, 1);
  horn.connect(crunch(ctx, 4)).connect(filter(ctx, 'highpass', 600)).connect(filter(ctx, 'bandpass', 1700, 0.9)).connect(gain(ctx, 2.2)).connect(level);

  /** A phrase on the megaphone, syllable by syllable. Returns how long it is. */
  const speak = (at: number): number => {
    const c = t();
    const words = 6 + Math.floor(Math.random() * 6);
    let when = at;
    for (let i = 0; i < words; i++) {
      const sec = around(0.11, 0.24);
      const pitch = c.speaker * around(0.9, 1.25) * (i === words - 1 ? 1.3 : 1);
      const buzz = tone(ctx, 'sawtooth', pitch, when, sec + 0.05);
      buzz.frequency.linearRampToValueAtTime(pitch * around(0.85, 1.1), when + sec);
      const env = envelope(ctx, when, c.megaphone, 0.02, sec);
      mouth(ctx, buzz, env, VOWELS[Math.floor(Math.random() * VOWELS.length)]!);
      env.connect(horn);
      when += sec + (Math.random() < 0.25 ? around(0.1, 0.25) : 0.03);
    }
    return when - at;
  };
  /** Everyone at once: "no more! no more!", twice. */
  const chant = (at: number): number => {
    const c = t();
    const beat = 60 / c.tempo;
    for (let bar = 0; bar < 2; bar++) {
      for (const [k, vowel] of [[0, VOWELS[1]!], [1, VOWELS[1]!], [2.2, VOWELS[1]!], [3.2, VOWELS[1]!]] as const) {
        const when = at + (bar * 4 + k) * beat;
        const sec = beat * 0.75;
        for (let v = 0; v < c.voices; v++) {
          const pitch = around(150, 290) * (k % 2 === 1 ? 0.92 : 1);
          const buzz = tone(ctx, 'sawtooth', pitch, when + around(0, 0.05), sec);
          const side = ctx.createStereoPanner();
          side.pan.value = around(-0.7, 0.7);
          const env = envelope(ctx, when, c.chant / c.voices, 0.04, sec);
          mouth(ctx, buzz, env, vowel);
          env.connect(side).connect(level);
        }
        hiss(when, sec).connect(filter(ctx, 'bandpass', 900, 0.8)).connect(envelope(ctx, when, c.chant * 0.25, 0.03, sec)).connect(level);
      }
    }
    return 8 * beat;
  };

  let playing = false;
  let nextAt = 0;
  let cheerAt = 0;
  return {
    /** `speaking` while the one with the megaphone is still on the stage and calm. */
    set(on: boolean, near: number, side: number, speaking: boolean): void {
      const c = t();
      const now = ctx.currentTime;
      if (on && !playing) nextAt = cheerAt = now + 0.5;
      playing = on;
      glide(level.gain, on ? c.volume * Math.max(0, near) ** 1.5 : 0, ctx, 0.4);
      glide(pan.pan, Math.max(-1, Math.min(1, side)) * 0.7, ctx, 0.3);
      if (!on || near <= 0) return;
      if (speaking && now >= nextAt) {
        const at = now + 0.05;
        const talk = speak(at);
        const sung = chant(at + talk + 0.35);
        nextAt = at + talk + 0.35 + sung + around(0.6, 2);
      }
      if (now >= cheerAt) {
        const size = around(0.3, 0.7);
        crowdCheer(ctx, level, hiss, now + 0.05, c.cheer * size, size);
        cheerAt = now + around(c.cheerGap * 0.6, c.cheerGap * 1.4);
      }
    },
  };
}

/**
 * The festival's stage: a house beat that carries across the playa, muffled from afar and clear up close,
 * and a crowd that cheers now and then. Set every frame.
 */
export function createStage(ctx: AudioContext, out: AudioNode) {
  const t = () => tuning.stage;
  const level = gain(ctx, 0);
  const muffle = filter(ctx, 'lowpass', t().muffled, 0.8);
  const pan = ctx.createStereoPanner();
  level.connect(muffle).connect(pan).connect(out);
  const hiss = hisser(ctx);
  const a = (semitones: number, octave = 0): number => 110 * 2 ** (semitones / 12 + octave);

  const kick = (at: number): void => {
    const o = tone(ctx, 'sine', 150, at, 0.3);
    o.frequency.exponentialRampToValueAtTime(42, at + 0.12);
    o.connect(envelope(ctx, at, 0.8, 0.003, 0.28)).connect(level);
  };
  const hat = (at: number, open: boolean): void => {
    hiss(at, open ? 0.15 : 0.05).connect(filter(ctx, 'highpass', 7000)).connect(envelope(ctx, at, open ? 0.35 : 0.2, 0.002, open ? 0.14 : 0.04)).connect(level);
  };
  const clap = (at: number): void => {
    for (const d of [0, 0.011, 0.023]) hiss(at + d, 0.12).connect(filter(ctx, 'bandpass', 1400, 1.2)).connect(envelope(ctx, at + d, 0.6, 0.002, 0.1)).connect(level);
  };
  const bass = (at: number, hz: number, sec: number): void => {
    const o = tone(ctx, 'sawtooth', hz, at, sec);
    const f = filter(ctx, 'lowpass', 900, 4);
    f.frequency.setValueAtTime(900, at);
    f.frequency.exponentialRampToValueAtTime(180, at + sec);
    o.connect(f).connect(envelope(ctx, at, 0.45, 0.005, sec)).connect(level);
  };
  const stab = (at: number, notes: readonly number[], sec: number): void => {
    for (const n of notes) {
      for (const detune of [-6, 6]) {
        const o = tone(ctx, 'sawtooth', a(n, 1), at, sec);
        o.detune.value = detune;
        o.connect(filter(ctx, 'lowpass', 2200, 1)).connect(envelope(ctx, at, 0.07, 0.01, sec)).connect(level);
      }
    }
  };
  const cheer = (at: number, size: number): void => crowdCheer(ctx, level, hiss, at, t().cheer * size, size);

  let playing = false;
  let step = 0;
  let next = 0;
  let cheerAt = 0;
  const schedule = (at: number, s: number): void => {
    const bar = Math.floor(s / STEPS) % ROOTS.length;
    const i = s % STEPS;
    const stepSec = 60 / t().tempo / 4;
    if (i % 4 === 0) kick(at);
    if (i % 4 === 2) hat(at, true);
    else if (i % 2 === 1) hat(at, false);
    if (i === 4 || i === 12) clap(at);
    if (BASS[i]) bass(at, a(ROOTS[bar]!, -1), stepSec * 1.6);
    if (i === 0 || i === 10) stab(at, CHORDS[bar]!, stepSec * (i === 0 ? 3 : 2));
  };

  return {
    /** `near` runs from 0 (out of earshot) to 1 (right at the stage); `side` from -1 (left) to 1 (right). */
    set(on: boolean, near: number, side: number): void {
      const c = t();
      const now = ctx.currentTime;
      if (on && !playing) {
        playing = true;
        step = 0;
        next = now + 0.1;
        cheerAt = now + around(c.cheerGap * 0.5, c.cheerGap * 1.5);
      }
      if (!on) playing = false;
      glide(level.gain, on ? c.volume * Math.max(0, near) ** 1.5 : 0, ctx, 0.4);
      glide(muffle.frequency, c.muffled + (c.clear - c.muffled) * Math.max(0, near) ** 2, ctx, 0.4);
      glide(pan.pan, Math.max(-1, Math.min(1, side)) * 0.7, ctx, 0.3);
      if (!playing) return;
      if (next < now - 0.1) next = now + 0.05;
      const stepSec = 60 / c.tempo / 4;
      while (next < now + LOOKAHEAD) {
        schedule(next, step++);
        next += stepSec;
      }
      if (now >= cheerAt) {
        cheer(now + 0.05, around(0.4, 0.8));
        cheerAt = now + around(c.cheerGap * 0.5, c.cheerGap * 1.5);
      }
    },
    /** Something exciting happened by the stage. */
    cheer(): void {
      if (playing) cheer(ctx.currentTime + 0.05, 1);
    },
  };
}
