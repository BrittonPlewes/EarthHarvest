import { tuning } from './engine';
import { around, envelope, filter, gain, glide, noiseBuffer, noiseBurst, osc, tone } from './nodes';

/**
 * Inside the mothership: a deep drone that breathes, air through the vents, an alarm for as long as
 * something is loose, and now and then the hull groaning.
 */
export function createAboard(ctx: AudioContext, out: AudioNode) {
  const level = gain(ctx, 0);
  level.connect(out);
  const drone = gain(ctx, 0);
  drone.connect(filter(ctx, 'lowpass', 260, 1)).connect(level);
  // Three strings that are slightly off from each other, so they beat slowly.
  for (const f of [41, 41.35, 61.9]) osc(ctx, 'sawtooth', f).connect(gain(ctx, 0.33)).connect(drone);
  const breath = osc(ctx, 'sine', 0.09);
  const depth = gain(ctx, 0);
  breath.connect(depth).connect(drone.gain);
  const vents = ctx.createBufferSource();
  vents.buffer = noiseBuffer(ctx);
  vents.loop = true;
  vents.start();
  const air = gain(ctx, 0);
  vents.connect(filter(ctx, 'bandpass', 620, 0.6)).connect(air).connect(level);

  /** Two rising whoops, muffled as if from the next hall. */
  const alarm = (at: number): void => {
    for (const k of [0, 1]) {
      const t = at + k * 0.62;
      const o = tone(ctx, 'square', 320, t, 0.5);
      o.frequency.exponentialRampToValueAtTime(610, t + 0.42);
      o.connect(filter(ctx, 'lowpass', 900, 2)).connect(envelope(ctx, t, tuning.aboard.alarmVolume, 0.05, 0.5)).connect(level);
    }
  };
  const groan = (at: number): void => {
    const sec = around(1.6, 3);
    const o = tone(ctx, 'sawtooth', around(70, 110), at, sec);
    o.frequency.linearRampToValueAtTime(around(45, 65), at + sec);
    const p = ctx.createStereoPanner();
    p.pan.value = around(-0.8, 0.8);
    o.connect(filter(ctx, 'bandpass', 320, 7)).connect(envelope(ctx, at, tuning.aboard.groanVolume, sec * 0.4, sec)).connect(p).connect(level);
  };
  let nextAlarm = 0;
  let nextGroan = ctx.currentTime + around(4, 12);
  return {
    /** `alarmed` while anybody is on the loose. */
    set(on: boolean, alarmed = false): void {
      const a = tuning.aboard;
      const now = ctx.currentTime;
      glide(level.gain, on ? 1 : 0, ctx, 0.8);
      drone.gain.value = a.drone * 0.75;
      depth.gain.value = a.drone * 0.25;
      air.gain.value = a.vents;
      if (!on) return;
      if (alarmed && nextAlarm < now) {
        alarm(now + 0.05);
        nextAlarm = now + a.alarmGap;
      }
      if (nextGroan < now) {
        groan(now + 0.05);
        nextGroan = now + a.groanGap * around(0.5, 1.5);
      }
    },
  };
}

/** The field around a cell gives way: a crackle, and the power running down. */
export function playFieldFails(ctx: AudioContext, out: AudioNode, at = ctx.currentTime): void {
  const v = tuning.aboard.fieldVolume;
  for (let i = 0; i < 7; i++) {
    const t = at + i * 0.09 + around(0, 0.05);
    noiseBurst(ctx, t, 0.05).connect(filter(ctx, 'highpass', 1800)).connect(envelope(ctx, t, v * 0.6, 0.002, 0.05)).connect(out);
  }
  const o = tone(ctx, 'sawtooth', 420, at, 1.3);
  o.frequency.exponentialRampToValueAtTime(38, at + 1.25);
  o.connect(filter(ctx, 'lowpass', 1100, 3)).connect(envelope(ctx, at, v, 0.02, 1.3)).connect(out);
}

/** Somebody is in an airlock: three quick beeps. */
export function playAirlockWarning(ctx: AudioContext, out: AudioNode, at = ctx.currentTime): void {
  for (const k of [0, 1, 2]) tone(ctx, 'square', 880, at + k * 0.16, 0.09).connect(filter(ctx, 'lowpass', 2600)).connect(envelope(ctx, at + k * 0.16, tuning.aboard.warningVolume, 0.005, 0.09)).connect(out);
}

/** The outer door opens: all the air rushes out, and then there is nothing to carry a sound. */
export function playAirlock(ctx: AudioContext, out: AudioNode, at = ctx.currentTime): void {
  const v = tuning.aboard.airlockVolume;
  noiseBurst(ctx, at, 0.12).connect(filter(ctx, 'lowpass', 240)).connect(envelope(ctx, at, v * 2.5, 0.004, 0.12)).connect(out);
  const rush = filter(ctx, 'bandpass', 2400, 0.7);
  rush.frequency.setValueAtTime(2600, at);
  rush.frequency.exponentialRampToValueAtTime(160, at + 1.3);
  noiseBurst(ctx, at, 1.4).connect(rush).connect(envelope(ctx, at, v * 1.6, 0.03, 1.4)).connect(out);
}
