import { tuning } from './engine';

/**
 * The sounds themselves, made from oscillators and noise. Loops are set every frame and follow
 * `tuning` as it changes; one-shots are fired and forget themselves.
 * Randomness here only changes how things sound, so it uses Math.random and not the game's seeded one.
 */

import { filter, gain, glide, lerp, noiseBuffer, osc, wobbler } from './nodes';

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
  // Two low saws a little apart, and a sine an octave below, through a filter that opens and closes: wub-wub-wub.
  const voices = [-1, 1].map((k) => {
    const o = osc(ctx, 'sawtooth', t.pitch);
    o.detune.value = (k * t.spread) / 2;
    return o;
  });
  const sub = osc(ctx, 'sine', t.pitch / 2);
  const tone = filter(ctx, 'lowpass', (t.tone + t.toneLow) / 2, 6);
  const level = gain(ctx, 0);
  for (const v of voices) v.connect(tone);
  tone.connect(level);
  sub.connect(gain(ctx, 0.8)).connect(level);
  level.connect(out);
  const wub = wobbler(ctx, t.wobbleRate, (t.tone - t.toneLow) / 2, tone.frequency);
  let wasOn = false;
  return {
    set(on: boolean): void {
      const b = tuning.beam;
      voices.forEach((v, i) => {
        v.frequency.value = b.pitch;
        v.detune.value = ((i * 2 - 1) * b.spread) / 2;
      });
      sub.frequency.value = b.pitch / 2;
      tone.frequency.value = (b.tone + b.toneLow) / 2;
      wub.lfo.frequency.value = b.wobbleRate;
      wub.depth.gain.value = (b.tone - b.toneLow) / 2;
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

/** `kind` picks the settings: the desert's dry `wind`, or the valley's softer `breeze` through leaves. */
export function createWind(ctx: AudioContext, out: AudioNode, kind: 'wind' | 'breeze' = 'wind') {
  const t = tuning[kind];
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
      const w = tuning[kind];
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
