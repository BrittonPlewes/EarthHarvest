import type { SpeciesId } from '../config/npcs/animals';
import { tuning } from './engine';
import { around, envelope, filter, gain, noiseBurst, tone } from './nodes';

/**
 * Cartoony people and animals, made like a voice is: a buzzing source shaped by vowel resonances (formants).
 * They are not meant to sound real, just alive and a bit silly.
 */

type Vowel = readonly [number, number, number];
const VOWELS = { a: [800, 1150, 2900], o: [450, 800, 2830], u: [325, 700, 2530], e: [400, 2000, 2550], i: [270, 2140, 2950] } as const satisfies Record<string, Vowel>;

/** Sends `source` through three formant filters that glide from one vowel to another, into `out`. */
function mouth(ctx: AudioContext, source: AudioNode, out: AudioNode, at: number, sec: number, from: Vowel, to: Vowel = from): void {
  from.forEach((hz, i) => {
    const f = filter(ctx, 'bandpass', hz, i === 0 ? 6 : 9);
    f.frequency.setValueAtTime(hz, at);
    f.frequency.linearRampToValueAtTime(to[i]!, at + sec);
    // Narrow filters let little through, so each is turned up to make up for it.
    const level = gain(ctx, [4, 2.4, 1][i]!);
    source.connect(f).connect(level).connect(out);
  });
}

/** Each person screams in their own voice: the same `seed` gives the same pitch. */
const pitchOf = (seed: number): number => {
  const v = tuning.voice;
  return v.low + ((seed * 0.6180339) % 1) * (v.high - v.low);
};

/** Lifted off the ground: "aaaAAAH!" rising. */
export function playScream(ctx: AudioContext, out: AudioNode, seed: number, at = ctx.currentTime): void {
  const v = tuning.voice;
  const f0 = pitchOf(seed);
  const sec = v.screamLength;
  const buzz = tone(ctx, 'sawtooth', f0, at, sec);
  buzz.frequency.exponentialRampToValueAtTime(f0 * v.screamRise, at + sec * 0.7);
  buzz.frequency.exponentialRampToValueAtTime(f0 * v.screamRise * 0.85, at + sec);
  const vib = tone(ctx, 'sine', 7.5, at, sec);
  const vibDepth = gain(ctx, f0 * 0.04);
  vib.connect(vibDepth).connect(buzz.frequency);
  const level = envelope(ctx, at, v.screamVolume, 0.06, sec);
  level.connect(out);
  mouth(ctx, buzz, level, at, sec, VOWELS.a, VOWELS.a);
  const breath = noiseBurst(ctx, at, sec);
  const breathLevel = gain(ctx, 0.25);
  breath.connect(breathLevel);
  mouth(ctx, breathLevel, level, at, sec, VOWELS.a);
}

/**
 * Dropped from the beam, now and then: the stock movie yelp. Two short rising cries and a long one
 * that breaks and falls away, "ah-AH-aaaahh". Always the same voice, as the joke needs.
 */
export function playYelp(ctx: AudioContext, out: AudioNode, at = ctx.currentTime): void {
  const v = tuning.voice;
  const f0 = v.yelpPitch;
  // Start, length, pitch from and to (as multiples of f0), loudness.
  const parts = [
    [0, 0.1, 1.15, 1.6, 0.7],
    [0.13, 0.12, 1.25, 1.75, 0.8],
    [0.28, 0.75, 1.8, 0.95, 1],
  ] as const;
  for (const [start, sec, from, to, loud] of parts) {
    const t = at + start;
    const buzz = tone(ctx, 'sawtooth', f0 * from, t, sec);
    buzz.frequency.linearRampToValueAtTime(f0 * Math.max(from, to) * 1.05, t + sec * 0.15);
    buzz.frequency.exponentialRampToValueAtTime(f0 * to, t + sec);
    // A strained wobble, wider on the long cry.
    const vib = tone(ctx, 'sine', 9, t, sec);
    vib.connect(gain(ctx, f0 * (sec > 0.5 ? 0.07 : 0.03))).connect(buzz.frequency);
    const level = envelope(ctx, t, v.yelpVolume * loud, 0.015, sec);
    level.connect(out);
    mouth(ctx, buzz, level, t, sec, VOWELS.a, sec > 0.5 ? VOWELS.o : VOWELS.a);
    const rasp = noiseBurst(ctx, t, sec);
    rasp.connect(gain(ctx, 0.35));
    mouth(ctx, rasp, level, t, sec, VOWELS.a);
  }
}

/** Panicking: a sharp breath in, "hhuh!". */
export function playGasp(ctx: AudioContext, out: AudioNode, seed: number, at = ctx.currentTime): void {
  const v = tuning.voice;
  const sec = v.gaspLength;
  const breath = noiseBurst(ctx, at, sec);
  const level = envelope(ctx, at, v.gaspVolume, 0.03, sec);
  level.connect(out);
  mouth(ctx, breath, level, at, sec, VOWELS.a, VOWELS.u);
  // A little voiced "uh" at the end of it.
  const f0 = pitchOf(seed) * 1.2;
  const uh = tone(ctx, 'sawtooth', f0, at + sec * 0.4, sec * 0.5);
  uh.frequency.exponentialRampToValueAtTime(f0 * 1.3, at + sec * 0.9);
  const uhLevel = envelope(ctx, at + sec * 0.4, v.gaspVolume * 0.5, 0.02, sec * 0.5);
  uhLevel.connect(out);
  mouth(ctx, uh, uhLevel, at + sec * 0.4, sec * 0.5, VOWELS.a);
}

export function playAnimal(ctx: AudioContext, out: AudioNode, species: SpeciesId, at = ctx.currentTime): void {
  const a = tuning.animals;
  if (species === 'cow') {
    // "Mmmoooo": low, closing from o to u, with a sag in the middle.
    const sec = a.mooLength * around(0.85, 1.15);
    const f0 = a.moo * around(0.9, 1.1);
    const buzz = tone(ctx, 'sawtooth', f0, at, sec);
    buzz.frequency.linearRampToValueAtTime(f0 * 1.15, at + sec * 0.3);
    buzz.frequency.linearRampToValueAtTime(f0 * 0.85, at + sec);
    const level = envelope(ctx, at, a.volume, 0.25, sec);
    level.connect(out);
    mouth(ctx, buzz, level, at, sec, VOWELS.u, VOWELS.o);
  } else if (species === 'sheep') {
    // "Baa-a-a": a shaky bleat.
    const sec = a.baaLength * around(0.85, 1.15);
    const f0 = a.baa * around(0.9, 1.1);
    const buzz = tone(ctx, 'sawtooth', f0, at, sec);
    const shake = tone(ctx, 'square', 9, at, sec);
    const shakeDepth = gain(ctx, f0 * 0.08);
    shake.connect(shakeDepth).connect(buzz.frequency);
    const level = envelope(ctx, at, a.volume, 0.04, sec);
    level.connect(out);
    mouth(ctx, buzz, level, at, sec, VOWELS.e, VOWELS.a);
  } else if (species === 'pig') {
    // Two or three snorty grunts.
    const grunts = Math.random() < 0.5 ? 2 : 3;
    for (let k = 0; k < grunts; k++) {
      const t = at + k * around(0.14, 0.2);
      const f0 = a.oink * around(0.9, 1.2);
      const buzz = tone(ctx, 'sawtooth', f0, t, 0.13);
      buzz.frequency.exponentialRampToValueAtTime(f0 * 0.7, t + 0.12);
      const snort = noiseBurst(ctx, t, 0.13);
      const snortLevel = gain(ctx, 0.6);
      const nose = filter(ctx, 'lowpass', 700, 4);
      const level = envelope(ctx, t, a.volume * 1.2, 0.01, 0.12);
      buzz.connect(nose);
      snort.connect(snortLevel).connect(nose);
      nose.connect(level).connect(out);
    }
  } else if (species === 'horse') {
    // A whinny: a high shaky cry that tumbles down, and a snort.
    const sec = a.neighLength * around(0.85, 1.15);
    const f0 = a.neigh * around(0.9, 1.1);
    const buzz = tone(ctx, 'sawtooth', f0, at, sec);
    buzz.frequency.linearRampToValueAtTime(f0 * 1.35, at + sec * 0.15);
    buzz.frequency.exponentialRampToValueAtTime(f0 * 0.45, at + sec);
    const shake = tone(ctx, 'sine', 13, at, sec);
    shake.connect(gain(ctx, f0 * 0.12)).connect(buzz.frequency);
    const level = envelope(ctx, at, a.volume, 0.05, sec);
    level.connect(out);
    mouth(ctx, buzz, level, at, sec, VOWELS.i, VOWELS.a);
    const t = at + sec + 0.05;
    noiseBurst(ctx, t, 0.25).connect(filter(ctx, 'bandpass', 900, 1.5)).connect(envelope(ctx, t, a.volume * 3, 0.01, 0.22)).connect(out);
  } else {
    // A few quick clucks.
    const clucks = 2 + Math.floor(Math.random() * 3);
    for (let k = 0; k < clucks; k++) {
      const t = at + k * around(0.09, 0.16);
      const hz = a.cluck * around(0.9, 1.15);
      const pip = tone(ctx, 'triangle', hz, t, 0.07);
      pip.frequency.exponentialRampToValueAtTime(hz * 0.6, t + 0.06);
      const level = envelope(ctx, t, a.volume * 3, 0.004, 0.06);
      const beak = filter(ctx, 'bandpass', hz * 1.3, 3);
      pip.connect(beak).connect(level).connect(out);
    }
  }
}
