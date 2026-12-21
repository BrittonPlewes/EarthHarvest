import { tuning } from './engine';

/**
 * The sounds themselves, made from oscillators and noise. Loops are set every frame and follow
 * `tuning` as it changes; one-shots are fired and forget themselves.
 * Randomness here only changes how things sound, so it uses Math.random and not the game's seeded one.
 */

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

function osc(ctx: AudioContext, type: OscillatorType, hz: number): OscillatorNode {
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.value = hz;
  o.start();
  return o;
}
function gain(ctx: AudioContext, value: number): GainNode {
  const g = ctx.createGain();
  g.gain.value = value;
  return g;
}
function filter(ctx: AudioContext, type: BiquadFilterType, hz: number, q = 0.7): BiquadFilterNode {
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.value = hz;
  f.Q.value = q;
  return f;
}
/** An LFO driving `param` by ± the returned gain's value. */
function wobbler(ctx: AudioContext, rate: number, depth: number, param: AudioParam): { lfo: OscillatorNode; depth: GainNode } {
  const lfo = osc(ctx, 'sine', rate);
  const g = gain(ctx, depth);
  lfo.connect(g).connect(param);
  return { lfo, depth: g };
}

let noise: AudioBuffer | null = null;
function noiseBuffer(ctx: AudioContext): AudioBuffer {
  if (noise && noise.sampleRate === ctx.sampleRate) return noise;
  noise = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
  const data = noise.getChannelData(0);
  // Brownish noise: softer and windier than plain white noise.
  let last = 0;
  for (let i = 0; i < data.length; i++) {
    last = (last + 0.04 * (Math.random() * 2 - 1)) / 1.04;
    data[i] = last * 3.5;
  }
  return noise;
}

/** Smoothly moves a setting; `sec` is roughly how long it takes to get most of the way. */
const glide = (param: AudioParam, value: number, ctx: AudioContext, sec: number): void => {
  param.setTargetAtTime(value, ctx.currentTime, Math.max(0.005, sec / 3));
};

export function createHum(ctx: AudioContext, out: AudioNode) {
  const t = tuning.hum;
  const low = osc(ctx, 'triangle', t.pitch);
  const buzz = osc(ctx, 'sawtooth', t.pitch * 2.01);
  const buzzLevel = gain(ctx, 0.25);
  const tone = filter(ctx, 'lowpass', t.tone);
  const level = gain(ctx, 0);
  low.connect(tone);
  buzz.connect(buzzLevel).connect(tone);
  tone.connect(level).connect(out);
  const waver = wobbler(ctx, t.waverRate, t.waver, low.frequency);
  waver.lfo.connect(waver.depth).connect(buzz.frequency);
  return {
    /** `speed` from 0 (hovering) to 1 (top speed). */
    set(on: boolean, speed: number): void {
      const h = tuning.hum;
      const s = Math.min(1, Math.max(0, speed));
      const sec = 1 / h.follow;
      const hz = lerp(h.pitch, h.pitchMoving, s);
      glide(low.frequency, hz, ctx, sec);
      glide(buzz.frequency, hz * 2.01, ctx, sec);
      glide(tone.frequency, lerp(h.tone, h.toneMoving, s), ctx, sec);
      glide(level.gain, on ? lerp(h.volume, h.volumeMoving, s) : 0, ctx, on ? sec : 0.25);
      waver.lfo.frequency.value = h.waverRate;
      waver.depth.gain.value = h.waver;
    },
  };
}

export function createBeamDrone(ctx: AudioContext, out: AudioNode) {
  const t = tuning.beam;
  const voices = [-1, 0, 1].map((k) => {
    const o = osc(ctx, 'sawtooth', t.pitch);
    o.detune.value = k * t.spread;
    return o;
  });
  const sparkle = osc(ctx, 'sine', t.pitch * 4);
  const sparkleLevel = gain(ctx, 0.5);
  const tone = filter(ctx, 'lowpass', t.tone, 2);
  const shimmer = gain(ctx, 1);
  const level = gain(ctx, 0);
  for (const v of voices) v.connect(tone);
  sparkle.connect(sparkleLevel).connect(tone);
  tone.connect(shimmer).connect(level).connect(out);
  const trem = wobbler(ctx, t.shimmerRate, t.shimmer / 2, shimmer.gain);
  let wasOn = false;
  return {
    set(on: boolean): void {
      const b = tuning.beam;
      voices.forEach((v, i) => {
        v.frequency.value = b.pitch;
        v.detune.value = (i - 1) * b.spread;
      });
      sparkle.frequency.value = b.pitch * 4;
      tone.frequency.value = b.tone;
      shimmer.gain.value = 1 - b.shimmer / 2;
      trem.lfo.frequency.value = b.shimmerRate;
      trem.depth.gain.value = b.shimmer / 2;
      if (on !== wasOn) glide(level.gain, on ? b.volume : 0, ctx, on ? b.attack : b.release);
      else if (on) level.gain.setTargetAtTime(b.volume, ctx.currentTime, 0.05);
      wasOn = on;
    },
  };
}

export function createLiftWhistle(ctx: AudioContext, out: AudioNode) {
  const t = tuning.lift;
  const o = osc(ctx, 'sine', t.pitch);
  const level = gain(ctx, 0);
  o.connect(level).connect(out);
  const vibrato = wobbler(ctx, t.vibratoRate, t.vibrato, o.frequency);
  const wobble = wobbler(ctx, t.wobbleRate, 0, o.frequency);
  return {
    /** `height` from 0 (just caught) to 1 (at the hatch); `stability` 1 = rock solid. */
    set(on: boolean, height: number, stability: number): void {
      const l = tuning.lift;
      glide(o.frequency, lerp(l.pitch, l.pitchTop, Math.min(1, Math.max(0, height))), ctx, 0.12);
      vibrato.lfo.frequency.value = l.vibratoRate;
      vibrato.depth.gain.value = l.vibrato;
      wobble.lfo.frequency.value = l.wobbleRate;
      glide(wobble.depth.gain, l.wobble * (1 - Math.min(1, Math.max(0, stability))) ** 1.5, ctx, 0.1);
      glide(level.gain, on ? l.volume : 0, ctx, on ? 0.08 : 0.15);
    },
  };
}

/** Something taken aboard. */
export function playCapture(ctx: AudioContext, out: AudioNode): void {
  const c = tuning.capture;
  const now = ctx.currentTime;
  const blip = osc(ctx, 'sine', c.pitch);
  blip.frequency.setValueAtTime(c.pitch, now);
  blip.frequency.exponentialRampToValueAtTime(c.pitchTop, now + c.sweep);
  const blipLevel = gain(ctx, 0);
  blipLevel.gain.setValueAtTime(0, now);
  blipLevel.gain.linearRampToValueAtTime(c.volume, now + 0.01);
  blipLevel.gain.exponentialRampToValueAtTime(0.001, now + c.sweep + 0.06);
  blip.connect(blipLevel).connect(out);
  blip.stop(now + c.sweep + 0.1);

  const at = now + c.sweep * 0.8;
  for (const [mult, share, type] of [[1, 1, 'sine'], [2.01, 0.35, 'triangle']] as const) {
    const chime = osc(ctx, type, c.chime * mult);
    const level = gain(ctx, 0);
    level.gain.setValueAtTime(0, at);
    level.gain.linearRampToValueAtTime(c.volume * 0.6 * share, at + 0.005);
    level.gain.exponentialRampToValueAtTime(0.001, at + c.chimeLength);
    chime.connect(level).connect(out);
    chime.stop(at + c.chimeLength + 0.05);
  }
}

/** Something lost from the beam. */
export function playDrop(ctx: AudioContext, out: AudioNode): void {
  const d = tuning.drop;
  const now = ctx.currentTime;
  const o = osc(ctx, 'triangle', d.pitch);
  o.frequency.setValueAtTime(d.pitch, now);
  o.frequency.exponentialRampToValueAtTime(Math.max(20, d.pitchBottom), now + d.length);
  const v = wobbler(ctx, 7, 18, o.frequency);
  const level = gain(ctx, 0);
  level.gain.setValueAtTime(0, now);
  level.gain.linearRampToValueAtTime(d.volume, now + 0.02);
  level.gain.setValueAtTime(d.volume, now + d.length * 0.6);
  level.gain.exponentialRampToValueAtTime(0.001, now + d.length);
  o.connect(level).connect(out);
  o.stop(now + d.length + 0.05);
  v.lfo.stop(now + d.length + 0.05);
}

export function createWind(ctx: AudioContext, out: AudioNode) {
  const t = tuning.wind;
  const source = ctx.createBufferSource();
  source.buffer = noiseBuffer(ctx);
  source.loop = true;
  source.start();
  const band = filter(ctx, 'bandpass', t.tone, t.narrow);
  const gusts = gain(ctx, 1);
  const level = gain(ctx, 0);
  source.connect(band).connect(gusts).connect(level).connect(out);
  const sweep = wobbler(ctx, t.gustRate, t.sweep, band.frequency);
  // A second, slower swell that doesn't line up with the first, so the gusts never repeat exactly.
  const swell = wobbler(ctx, t.gustRate * 0.61, t.gusts / 2, gusts.gain);
  return {
    set(on: boolean): void {
      const w = tuning.wind;
      band.frequency.value = w.tone;
      band.Q.value = w.narrow;
      sweep.lfo.frequency.value = w.gustRate;
      sweep.depth.gain.value = w.sweep;
      swell.lfo.frequency.value = w.gustRate * 0.61;
      swell.depth.gain.value = w.gusts / 2;
      gusts.gain.value = 1 - w.gusts / 2;
      glide(level.gain, on ? w.volume : 0, ctx, 1.5);
    },
  };
}

export function createCrickets(ctx: AudioContext, out: AudioNode) {
  const level = gain(ctx, 0);
  level.connect(out);
  const crickets: Array<{ next: number; pan: StereoPannerNode; tune: number }> = [];
  const chirp = (at: number, hz: number, pan: AudioNode): void => {
    const c = tuning.crickets;
    const o = osc(ctx, 'sine', hz);
    const env = gain(ctx, 0);
    const pulse = 1 / c.pulseRate;
    for (let k = 0; k < c.pulsesPerChirp; k++) {
      const p = at + k * pulse;
      env.gain.setValueAtTime(0, p);
      env.gain.linearRampToValueAtTime(1, p + pulse * 0.15);
      env.gain.linearRampToValueAtTime(0, p + pulse * 0.7);
    }
    o.connect(env).connect(pan);
    o.stop(at + c.pulsesPerChirp * pulse + 0.05);
  };
  return {
    /** `night` is the share of the night gone, from 0 at sunset to 1 at dawn. */
    set(on: boolean, night: number): void {
      const c = tuning.crickets;
      while (crickets.length < Math.round(c.count)) {
        const pan = ctx.createStereoPanner();
        pan.pan.value = Math.random() * 1.6 - 0.8;
        pan.connect(level);
        crickets.push({ next: ctx.currentTime + Math.random() * c.gap * 2, pan, tune: 0.94 + Math.random() * 0.12 });
      }
      const dawn = Math.min(1, Math.max(0, (night - c.quietFrom) / Math.max(0.01, c.quietBy - c.quietFrom)));
      glide(level.gain, on ? c.volume * (1 - dawn) : 0, ctx, 1);
      if (!on || dawn >= 1) return;
      const horizon = ctx.currentTime + 0.15;
      for (const [i, k] of crickets.entries()) {
        if (i >= c.count) break;
        while (k.next < horizon) {
          if (k.next > ctx.currentTime) chirp(k.next, c.pitch * k.tune, k.pan);
          k.next += c.gap * (0.67 + Math.random() * 0.66);
        }
      }
    },
  };
}
