import { tuning } from './engine';
import { around, envelope, filter, gain, noiseBurst, tone } from './nodes';

/** A ray gun: "pyew". */
export function playRay(ctx: AudioContext, out: AudioNode, at = ctx.currentTime): void {
  const r = tuning.ray;
  const o = tone(ctx, 'square', r.pitch * around(0.85, 1.15), at, r.length);
  o.frequency.exponentialRampToValueAtTime(r.pitchBottom, at + r.length);
  o.connect(filter(ctx, 'lowpass', 3200, 2)).connect(envelope(ctx, at, r.volume, 0.002, r.length)).connect(out);
}

/** One of the hive's own, taken up by the beam: an offended warble. */
export function playWarble(ctx: AudioContext, out: AudioNode, seed: number, at = ctx.currentTime): void {
  const h = tuning.hive;
  const f0 = h.pitch * (0.75 + ((seed * 0.6180339) % 1) * 0.6);
  const o = tone(ctx, 'triangle', f0, at, h.length);
  o.frequency.linearRampToValueAtTime(f0 * 1.9, at + h.length * 0.45);
  o.frequency.exponentialRampToValueAtTime(f0 * 0.7, at + h.length);
  tone(ctx, 'square', 23, at, h.length).connect(gain(ctx, f0 * 0.3)).connect(o.frequency);
  o.connect(filter(ctx, 'bandpass', f0 * 2, 1.2)).connect(envelope(ctx, at, h.volume, 0.02, h.length)).connect(out);
}

/** The mothership goes up: a gasp of silence, then everything at once, rolling away into the dark. */
export function playDoom(ctx: AudioContext, out: AudioNode, at = ctx.currentTime): void {
  const d = tuning.doom;
  const roar = filter(ctx, 'lowpass', 2400, 0.6);
  roar.frequency.setValueAtTime(2400, at);
  roar.frequency.exponentialRampToValueAtTime(70, at + d.length);
  // Several bursts in a row, because one noise burst is short.
  for (let t = 0; t < d.length; t += 0.6) noiseBurst(ctx, at + t, 1.1).connect(envelope(ctx, at + t, Math.exp(-t * 0.7), 0.02, 1.1)).connect(roar);
  roar.connect(gain(ctx, d.volume)).connect(out);
  const boom = tone(ctx, 'sine', 95, at, d.length);
  boom.frequency.exponentialRampToValueAtTime(22, at + d.length * 0.7);
  boom.connect(envelope(ctx, at, d.volume * 0.9, 0.01, d.length)).connect(out);
}
