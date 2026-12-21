/** Small building blocks for the sounds. */

export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

export function osc(ctx: AudioContext, type: OscillatorType, hz: number): OscillatorNode {
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.value = hz;
  o.start();
  return o;
}
export function gain(ctx: AudioContext, value: number): GainNode {
  const g = ctx.createGain();
  g.gain.value = value;
  return g;
}
export function filter(ctx: AudioContext, type: BiquadFilterType, hz: number, q = 0.7): BiquadFilterNode {
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.value = hz;
  f.Q.value = q;
  return f;
}
/** An LFO driving `param` by ± the returned gain's value. */
export function wobbler(ctx: AudioContext, rate: number, depth: number, param: AudioParam): { lfo: OscillatorNode; depth: GainNode } {
  const lfo = osc(ctx, 'sine', rate);
  const g = gain(ctx, depth);
  lfo.connect(g).connect(param);
  return { lfo, depth: g };
}

let noise: AudioBuffer | null = null;
export function noiseBuffer(ctx: AudioContext): AudioBuffer {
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
export const glide = (param: AudioParam, value: number, ctx: AudioContext, sec: number): void => {
  param.setTargetAtTime(value, ctx.currentTime, Math.max(0.005, sec / 3));
};

/** Noise that plays once, from `at` for `sec` seconds. */
export function noiseBurst(ctx: AudioContext, at: number, sec: number): AudioBufferSourceNode {
  const n = ctx.createBufferSource();
  n.buffer = noiseBuffer(ctx);
  n.loop = true;
  n.start(at, Math.random() * 2);
  n.stop(at + sec + 0.05);
  return n;
}
/** A gain that swells to `peak` in `attack` seconds and dies away over `decay`. */
export function envelope(ctx: AudioContext, at: number, peak: number, attack: number, decay: number): GainNode {
  const g = gain(ctx, 0);
  g.gain.setValueAtTime(0, at);
  g.gain.linearRampToValueAtTime(peak, at + attack);
  g.gain.exponentialRampToValueAtTime(0.0005, at + attack + decay);
  return g;
}
/** An oscillator that plays once, from `at` for `sec` seconds. */
export function tone(ctx: AudioContext, type: OscillatorType, hz: number, at: number, sec: number): OscillatorNode {
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(hz, at);
  o.start(at);
  o.stop(at + sec + 0.05);
  return o;
}
/** Somewhere between `a` and `b`. */
export const around = (a: number, b: number): number => a + Math.random() * (b - a);
