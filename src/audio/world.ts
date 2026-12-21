import { tuning } from './engine';
import { around, envelope, filter, gain, glide, noiseBurst, osc, tone } from './nodes';

/** Gunfire, crashes, explosions and sirens. */

export function playShot(ctx: AudioContext, out: AudioNode, at = ctx.currentTime): void {
  const s = tuning.shot;
  const crack = noiseBurst(ctx, at, s.length);
  const bright = filter(ctx, 'highpass', s.crack * around(0.8, 1.2), 0.8);
  crack.connect(bright).connect(envelope(ctx, at, s.volume, 0.001, s.length * 0.4)).connect(out);
  const thump = tone(ctx, 'sine', s.thump * 2, at, s.length);
  thump.frequency.exponentialRampToValueAtTime(s.thump * 0.5, at + s.length);
  thump.connect(envelope(ctx, at, s.volume * 0.8, 0.002, s.length)).connect(out);
}

/** A bullet striking the hull. */
export function playHit(ctx: AudioContext, out: AudioNode, at = ctx.currentTime): void {
  const h = tuning.hit;
  const f0 = h.pitch * around(0.9, 1.1);
  const level = envelope(ctx, at, h.volume, 0.002, h.ring);
  level.connect(out);
  // Inharmonic partials make it sound like a metal plate rather than a note.
  for (const [mult, share] of [[1, 1], [2.76, 0.5], [5.4, 0.3], [8.9, 0.15]] as const) {
    const o = tone(ctx, 'sine', f0 * mult, at, h.ring);
    o.connect(gain(ctx, share)).connect(level);
  }
  const ping = noiseBurst(ctx, at, 0.05);
  ping.connect(filter(ctx, 'highpass', 3000)).connect(envelope(ctx, at, h.volume, 0.001, 0.04)).connect(out);
}

/** Something heavy landing or breaking: a thud, and a rattle if `wreck`. */
export function playCrash(ctx: AudioContext, out: AudioNode, wreck: boolean, at = ctx.currentTime): void {
  const c = tuning.crash;
  const thud = noiseBurst(ctx, at, c.length);
  thud.connect(filter(ctx, 'lowpass', c.tone)).connect(envelope(ctx, at, c.volume * 1.6, 0.004, c.length)).connect(out);
  const boom = tone(ctx, 'sine', 90, at, c.length);
  boom.frequency.exponentialRampToValueAtTime(40, at + c.length);
  boom.connect(envelope(ctx, at, c.volume, 0.004, c.length)).connect(out);
  if (!wreck) return;
  // Bits and pieces clattering down.
  for (let k = 0; k < 9; k++) {
    const t = at + 0.05 + Math.random() * c.rattle;
    const bit = noiseBurst(ctx, t, 0.06);
    bit.connect(filter(ctx, 'bandpass', around(900, 3500), 4)).connect(envelope(ctx, t, c.volume * around(0.5, 1.2), 0.002, 0.06)).connect(out);
  }
}

/** Fuel going up. */
export function playExplosion(ctx: AudioContext, out: AudioNode, at = ctx.currentTime): void {
  const e = tuning.explosion;
  const blast = noiseBurst(ctx, at, e.length);
  const muffle = filter(ctx, 'lowpass', e.tone * 4, 0.5);
  muffle.frequency.setValueAtTime(e.tone * 4, at);
  muffle.frequency.exponentialRampToValueAtTime(e.tone * 0.4, at + e.length);
  blast.connect(muffle).connect(envelope(ctx, at, e.volume * 2.2, 0.01, e.length)).connect(out);
  const boom = tone(ctx, 'sine', e.drop * 1.6, at, e.length);
  boom.frequency.exponentialRampToValueAtTime(e.drop * 0.35, at + e.length * 0.7);
  boom.connect(envelope(ctx, at, e.volume, 0.01, e.length * 0.8)).connect(out);
}

/** Sewage: a wet splat and a blorp. */
export function playSplat(ctx: AudioContext, out: AudioNode, at = ctx.currentTime): void {
  const s = tuning.splat;
  const wet = noiseBurst(ctx, at, 0.35);
  wet.connect(filter(ctx, 'bandpass', s.tone * 2, 1.2)).connect(envelope(ctx, at, s.volume * 2, 0.005, 0.3)).connect(out);
  for (let k = 0; k < 3; k++) {
    const t = at + 0.15 + k * around(0.12, 0.22);
    const b = tone(ctx, 'sine', s.blorp * around(0.8, 1.3), t, 0.12);
    b.frequency.exponentialRampToValueAtTime(s.blorp * 2.2, t + 0.1);
    b.connect(envelope(ctx, t, s.volume * 0.6, 0.01, 0.1)).connect(out);
  }
}

/** The hive's monitor tuning in: crackle and a faint carrier tone. */
export function playCrackle(ctx: AudioContext, out: AudioNode, at = ctx.currentTime): void {
  const c = tuning.crackle;
  const hiss = noiseBurst(ctx, at, c.length);
  hiss.connect(filter(ctx, 'bandpass', c.tone, 0.6)).connect(envelope(ctx, at, c.volume * 1.5, 0.02, c.length)).connect(out);
  for (let k = 0; k < c.pops; k++) {
    const t = at + Math.random() * c.length;
    const pop = noiseBurst(ctx, t, 0.01);
    pop.connect(filter(ctx, 'highpass', 1500)).connect(envelope(ctx, t, c.volume * around(1, 4), 0.0005, 0.008)).connect(out);
  }
  const carrier = tone(ctx, 'sine', 1000, at, c.length);
  carrier.frequency.exponentialRampToValueAtTime(620, at + c.length);
  carrier.connect(envelope(ctx, at, c.volume * 0.35, 0.05, c.length)).connect(out);
}

/** A warning from the hive: an uneasy chord that sags as it fades. */
export function playChord(ctx: AudioContext, out: AudioNode, at = ctx.currentTime): void {
  const c = tuning.chord;
  const level = envelope(ctx, at, c.volume, c.attack, c.length);
  const shade = filter(ctx, 'lowpass', c.tone, 1);
  shade.connect(level).connect(out);
  // Root, tritone and a slightly flat octave-and-a-bit: not a happy chord.
  for (const [ratio, share] of [[1, 1], [Math.SQRT2, 0.7], [2.38, 0.45], [0.5, 0.6]] as const) {
    const o = tone(ctx, 'sawtooth', c.root * ratio, at, c.attack + c.length);
    o.detune.setValueAtTime(around(-6, 6), at);
    o.detune.linearRampToValueAtTime(-c.sag, at + c.attack + c.length);
    o.connect(gain(ctx, share * 0.4)).connect(shade);
  }
}

/** One siren: police wail slowly, the FBI yelps quickly. Set each frame with how close and to which side. */
export function createSiren(ctx: AudioContext, out: AudioNode) {
  const s = tuning.siren;
  const o = osc(ctx, 'square', s.low);
  const shape = filter(ctx, 'lowpass', 2400, 1);
  const level = gain(ctx, 0);
  const pan = ctx.createStereoPanner();
  o.connect(shape).connect(level).connect(pan).connect(out);
  let phase = Math.random();
  let last = ctx.currentTime;
  return {
    /** `near` from 0 (out of earshot) to 1 (right below); `side` -1 left to 1 right. */
    set(near: number, side: number, fast: boolean): void {
      const t = tuning.siren;
      const now = ctx.currentTime;
      phase = (phase + (now - last) / (fast ? t.fbiCycle : t.cycle)) % 1;
      last = now;
      const up = fast ? (phase < 0.5 ? 1 : 0) : 0.5 - 0.5 * Math.cos(phase * Math.PI * 2);
      glide(o.frequency, t.low + (t.high - t.low) * up, ctx, fast ? 0.03 : 0.08);
      glide(level.gain, t.volume * near ** t.falloff, ctx, 0.15);
      glide(pan.pan, Math.max(-1, Math.min(1, side)) * 0.8, ctx, 0.15);
    },
  };
}

/** The saucer diving from space to the Earth: a rising rush of air and a swell, `sec` long. */
export function playDive(ctx: AudioContext, out: AudioNode, sec: number, at = ctx.currentTime): void {
  const d = tuning.dive;
  const rush = noiseBurst(ctx, at, sec + 1);
  const band = filter(ctx, 'bandpass', 250, 1.2);
  band.frequency.setValueAtTime(250, at);
  band.frequency.exponentialRampToValueAtTime(2800, at + sec);
  band.frequency.exponentialRampToValueAtTime(600, at + sec + 1);
  const level = gain(ctx, 0);
  level.gain.setValueAtTime(0, at);
  level.gain.linearRampToValueAtTime(d.volume, at + sec * 0.9);
  level.gain.exponentialRampToValueAtTime(0.0005, at + sec + 1);
  rush.connect(band).connect(level).connect(out);
  // A rising chord swelling under the rush.
  for (const [ratio, share] of [[1, 1], [1.5, 0.7], [2, 0.5]] as const) {
    const o = tone(ctx, 'sawtooth', d.pitch * ratio, at, sec + 1);
    o.frequency.exponentialRampToValueAtTime(d.pitch * ratio * 2, at + sec);
    const swell = gain(ctx, 0);
    swell.gain.setValueAtTime(0, at);
    swell.gain.linearRampToValueAtTime(d.volume * 0.25 * share, at + sec);
    swell.gain.exponentialRampToValueAtTime(0.0005, at + sec + 1);
    o.connect(filter(ctx, 'lowpass', 1800)).connect(swell).connect(out);
  }
}
