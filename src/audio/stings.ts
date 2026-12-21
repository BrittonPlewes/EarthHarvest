import { tuning } from './engine';
import { envelope, filter, gain, noiseBurst, tone } from './nodes';

/** Short pieces of music for moments: winning, being shot down, the quota, a request, the end of the race. */

const hz = (midi: number): number => 440 * 2 ** ((midi - 69) / 12);

/** A brass chord: detuned saws through a filter that opens as it swells. */
function brass(ctx: AudioContext, out: AudioNode, at: number, notes: readonly number[], sec: number, loud: number): void {
  const shade = filter(ctx, 'lowpass', 700, 1.5);
  shade.frequency.setValueAtTime(600, at);
  shade.frequency.exponentialRampToValueAtTime(3200, at + 0.08);
  shade.frequency.exponentialRampToValueAtTime(1400, at + sec);
  const level = gain(ctx, 0);
  level.gain.setValueAtTime(0, at);
  level.gain.linearRampToValueAtTime(loud, at + 0.03);
  level.gain.setValueAtTime(loud, at + sec * 0.7);
  level.gain.exponentialRampToValueAtTime(0.0005, at + sec);
  shade.connect(level).connect(out);
  for (const n of notes) {
    for (const detune of [-9, 9]) {
      const o = tone(ctx, 'sawtooth', hz(n), at, sec);
      o.detune.value = detune;
      o.connect(shade);
    }
  }
}
/** The theremin's voice: a sine with vibrato, gliding through `notes` ([start, midi, length]). */
function theremin(ctx: AudioContext, out: AudioNode, at: number, notes: readonly (readonly [number, number, number])[], loud: number): void {
  const first = notes[0]!;
  const last = notes[notes.length - 1]!;
  const end = last[0] + last[2];
  const o = tone(ctx, 'sine', hz(first[1]), at, end);
  tone(ctx, 'sine', 5.8, at, end).connect(gain(ctx, hz(first[1]) * 0.02)).connect(o.frequency);
  const level = gain(ctx, 0);
  for (const [start, midi, sec] of notes) {
    o.frequency.setTargetAtTime(hz(midi), at + start, 0.03);
    level.gain.setTargetAtTime(loud, at + start, 0.03);
    level.gain.setTargetAtTime(start + sec >= end ? 0 : loud, at + start + sec - 0.05, start + sec >= end ? 0.25 : 0.03);
  }
  o.connect(level).connect(out);
}
function crash(ctx: AudioContext, out: AudioNode, at: number, loud: number): void {
  noiseBurst(ctx, at, 2.5).connect(filter(ctx, 'highpass', 4500, 0.5)).connect(envelope(ctx, at, loud, 0.003, 2.2)).connect(out);
}
function kick(ctx: AudioContext, out: AudioNode, at: number, loud: number): void {
  const o = tone(ctx, 'sine', 160, at, 0.5);
  o.frequency.exponentialRampToValueAtTime(40, at + 0.35);
  o.connect(envelope(ctx, at, loud, 0.002, 0.45)).connect(out);
}
function snare(ctx: AudioContext, out: AudioNode, at: number, loud: number): void {
  noiseBurst(ctx, at, 0.3).connect(filter(ctx, 'bandpass', 1800, 0.6)).connect(envelope(ctx, at, loud, 0.002, 0.22)).connect(out);
}

/** Night won: brass hits D major, the theremin opens the main theme, and a crash rings out. */
export function playWin(ctx: AudioContext, out: AudioNode, at = ctx.currentTime): void {
  const v = tuning.stings.volume;
  brass(ctx, out, at, [50, 57, 62, 66], 0.22, v * 0.3);
  brass(ctx, out, at + 0.3, [50, 57, 62, 66, 69], 2.4, v * 0.35);
  kick(ctx, out, at + 0.3, v * 0.8);
  crash(ctx, out, at + 0.3, v * 0.6);
  theremin(ctx, out, at + 0.55, [[0, 69, 0.35], [0.4, 74, 0.5], [0.95, 78, 1.4]], v * 0.6);
}

/** Shot down: the theremin wobbles and slides down, then a sad "wah-wah-wahhh" and a thud. */
export function playLose(ctx: AudioContext, out: AudioNode, at = ctx.currentTime): void {
  const v = tuning.stings.volume;
  const o = tone(ctx, 'sine', hz(74), at, 1.1);
  o.frequency.exponentialRampToValueAtTime(hz(50), at + 1);
  tone(ctx, 'sine', 9, at, 1.1).connect(gain(ctx, 25)).connect(o.frequency);
  o.connect(envelope(ctx, at, v * 0.55, 0.03, 1)).connect(out);
  // Wah, wah, wah-ahh: each note bends down, the last one wobbles.
  const wahs = [[1.15, 63, 0.4], [1.6, 62, 0.4], [2.05, 61, 1.3]] as const;
  for (const [start, midi, sec] of wahs) {
    const t = at + start;
    const shade = filter(ctx, 'lowpass', 400, 4);
    shade.frequency.setValueAtTime(400, t);
    shade.frequency.linearRampToValueAtTime(1600, t + 0.12);
    shade.frequency.linearRampToValueAtTime(500, t + sec);
    for (const detune of [-8, 8]) {
      const b = tone(ctx, 'sawtooth', hz(midi - 12), t, sec);
      b.detune.value = detune;
      b.frequency.linearRampToValueAtTime(hz(midi - 12.6), t + sec);
      if (sec > 1) tone(ctx, 'sine', 6, t + 0.3, sec - 0.3).connect(gain(ctx, 3)).connect(b.frequency);
      b.connect(shade);
    }
    shade.connect(envelope(ctx, t, v * 0.5, 0.04, sec)).connect(out);
  }
  kick(ctx, out, at + 3.2, v * 1.2);
}

/** The quota is met: three rising notes in the hive's uneasy harmony. */
export function playQuota(ctx: AudioContext, out: AudioNode, at = ctx.currentTime): void {
  const v = tuning.stings.volume;
  [62, 68, 74].forEach((midi, k) => {
    const t = at + k * 0.16;
    for (const [mult, share] of [[1, 1], [2.756, 0.25]] as const) {
      tone(ctx, 'sine', hz(midi) * mult, t, 1.2).connect(envelope(ctx, t, v * 0.7 * share, 0.005, 1.1)).connect(out);
    }
  });
}

/** A special request is done: a sparkly ding and a shimmer of coins. */
export function playRequest(ctx: AudioContext, out: AudioNode, at = ctx.currentTime): void {
  const v = tuning.stings.volume;
  for (const [dt, midi] of [[0, 81], [0.09, 88]] as const) {
    const t = at + dt;
    tone(ctx, 'sine', hz(midi), t, 0.8).connect(envelope(ctx, t, v * 0.6, 0.003, 0.7)).connect(out);
    tone(ctx, 'triangle', hz(midi + 12), t, 0.3).connect(envelope(ctx, t, v * 0.1, 0.002, 0.25)).connect(out);
  }
  for (let k = 0; k < 8; k++) {
    const t = at + 0.15 + k * 0.035;
    tone(ctx, 'square', hz(96 + (k % 3) * 2), t, 0.05).connect(filter(ctx, 'highpass', 3000)).connect(envelope(ctx, t, v * 0.05, 0.001, 0.04)).connect(out);
  }
}

/** The end of the race: a drum fill into a big final chord, a step above the race's key. */
export function playRaceEnd(ctx: AudioContext, out: AudioNode, at = ctx.currentTime): void {
  const v = tuning.stings.volume;
  const step = 60 / 140 / 4;
  for (let k = 0; k < 8; k++) snare(ctx, out, at + k * step, v * (0.4 + k * 0.1));
  const hit = at + 8 * step;
  brass(ctx, out, hit, [40, 52, 59, 64, 68], 2.2, v * 0.35);
  kick(ctx, out, hit, v * 0.8);
  crash(ctx, out, hit, v * 0.6);
  theremin(ctx, out, hit + 0.1, [[0, 76, 0.3], [0.3, 80, 1.6]], v * 0.5);
}
