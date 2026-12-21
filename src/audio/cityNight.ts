import { tuning } from './engine';
import { around, envelope, filter, gain, glide, noiseBuffer, noiseBurst, osc, tone } from './nodes';

/**
 * The city at night: a low roar of traffic and the buzz of neon all the time, and now and then a car
 * going past, a siren far off that isn't after you, a horn, pigeons on a roof, a train.
 */
export function createCityNight(ctx: AudioContext, out: AudioNode) {
  const level = gain(ctx, 0);
  level.connect(out);
  const side = (from = -0.85, to = 0.85): StereoPannerNode => {
    const p = ctx.createStereoPanner();
    p.pan.value = around(from, to);
    p.connect(level);
    return p;
  };
  // Always there: traffic far off, swelling slowly, and a mains hum from signs.
  const roar = ctx.createBufferSource();
  roar.buffer = noiseBuffer(ctx);
  roar.loop = true;
  roar.start();
  const roarTone = filter(ctx, 'lowpass', tuning.city.roarTone, 0.5);
  const roarLevel = gain(ctx, 0);
  const swell = osc(ctx, 'sine', 0.05);
  const swellDepth = gain(ctx, 0);
  swell.connect(swellDepth).connect(roarLevel.gain);
  roar.connect(roarTone).connect(roarLevel).connect(level);
  const hum = osc(ctx, 'square', 120);
  const humLevel = gain(ctx, 0);
  hum.connect(filter(ctx, 'bandpass', 240, 4)).connect(humLevel).connect(level);

  const car = (at: number): void => {
    const c = tuning.city;
    const sec = around(2.5, 4);
    const pan = side(0, 0);
    const dir = Math.random() < 0.5 ? -1 : 1;
    pan.pan.setValueAtTime(-0.9 * dir, at);
    pan.pan.linearRampToValueAtTime(0.9 * dir, at + sec);
    const swoosh = noiseBurst(ctx, at, sec);
    const tyre = filter(ctx, 'bandpass', 500, 0.8);
    tyre.frequency.setValueAtTime(700, at);
    tyre.frequency.exponentialRampToValueAtTime(350, at + sec);
    const loud = gain(ctx, 0);
    loud.gain.setValueAtTime(0, at);
    loud.gain.linearRampToValueAtTime(c.carVolume * 3, at + sec / 2);
    loud.gain.linearRampToValueAtTime(0, at + sec);
    swoosh.connect(tyre).connect(loud).connect(pan);
    // The engine note drops as it passes.
    const engine = tone(ctx, 'sawtooth', 95, at, sec);
    engine.frequency.setValueAtTime(105, at);
    engine.frequency.linearRampToValueAtTime(82, at + sec);
    engine.connect(filter(ctx, 'lowpass', 400)).connect(gain(ctx, 0.25)).connect(loud);
  };
  const siren = (at: number): void => {
    const c = tuning.city;
    const sec = around(5, 8);
    // The same nee-naw as the police, far off.
    const s = tuning.siren;
    const o = tone(ctx, 'triangle', s.high, at, sec);
    for (let t = 0; t < sec; t += s.cycle) {
      o.frequency.setTargetAtTime(s.high, at + t, 0.01);
      o.frequency.setTargetAtTime(s.low, at + t + s.cycle / 2, 0.01);
    }
    const loud = gain(ctx, 0);
    loud.gain.setValueAtTime(0, at);
    loud.gain.linearRampToValueAtTime(c.sirenVolume, at + sec * 0.4);
    loud.gain.linearRampToValueAtTime(0, at + sec);
    // Far off, between buildings: muffled and echoing.
    const far = filter(ctx, 'lowpass', 1400);
    const pan = side();
    o.connect(far).connect(loud).connect(pan);
    const echo = ctx.createDelay(1);
    echo.delayTime.value = 0.45;
    loud.connect(echo).connect(gain(ctx, 0.4)).connect(pan);
  };
  const horn = (at: number): void => {
    const c = tuning.city;
    const sec = Math.random() < 0.5 ? 0.25 : 0.6;
    const pan = side();
    const toot = gain(ctx, 0);
    toot.connect(filter(ctx, 'lowpass', 1600)).connect(pan);
    for (const f of [350, 440]) tone(ctx, 'square', f * around(0.95, 1.05), at, sec).connect(toot);
    toot.gain.setValueAtTime(0, at);
    toot.gain.linearRampToValueAtTime(c.hornVolume, at + 0.02);
    toot.gain.setValueAtTime(c.hornVolume, at + sec - 0.03);
    toot.gain.linearRampToValueAtTime(0, at + sec);
  };
  const pigeons = (at: number): void => {
    const c = tuning.city;
    const pan = side();
    // Coo-ROO-coo, two or three times.
    const calls = 2 + Math.floor(Math.random() * 2);
    for (let k = 0; k < calls; k++) {
      const t = at + k * around(0.9, 1.3);
      const f = around(280, 340);
      for (const [dt, sec, up] of [[0, 0.18, 1.1], [0.22, 0.35, 1.25], [0.6, 0.25, 1]] as const) {
        const v = tone(ctx, 'sine', f, t + dt, sec);
        v.frequency.linearRampToValueAtTime(f * up, t + dt + sec * 0.4);
        v.frequency.linearRampToValueAtTime(f, t + dt + sec);
        tone(ctx, 'sine', 24, t + dt, sec).connect(gain(ctx, f * 0.03)).connect(v.frequency);
        v.connect(envelope(ctx, t + dt, c.pigeonVolume, 0.04, sec)).connect(pan);
      }
    }
  };
  const train = (at: number): void => {
    const c = tuning.city;
    const sec = around(8, 12);
    const loud = gain(ctx, 0);
    loud.gain.setValueAtTime(0, at);
    loud.gain.linearRampToValueAtTime(c.trainVolume, at + sec * 0.4);
    loud.gain.linearRampToValueAtTime(0, at + sec);
    loud.connect(side(-0.6, 0.6));
    noiseBurst(ctx, at, sec).connect(filter(ctx, 'lowpass', 180, 0.7)).connect(gain(ctx, 3)).connect(loud);
    // Clackety-clack over the joints.
    for (let t = 0.3; t < sec; t += 0.62) {
      for (const dt of [0, 0.12]) {
        noiseBurst(ctx, at + t + dt, 0.04).connect(filter(ctx, 'bandpass', 900, 2)).connect(envelope(ctx, at + t + dt, 0.5, 0.002, 0.04)).connect(loud);
      }
    }
  };

  const things = [
    { play: car, gap: () => tuning.city.carGap, next: ctx.currentTime + around(1, 5) },
    { play: siren, gap: () => tuning.city.sirenGap, next: ctx.currentTime + around(10, 30) },
    { play: horn, gap: () => tuning.city.hornGap, next: ctx.currentTime + around(5, 20) },
    { play: pigeons, gap: () => tuning.city.pigeonGap, next: ctx.currentTime + around(3, 12) },
    { play: train, gap: () => tuning.city.trainGap, next: ctx.currentTime + around(20, 50) },
  ];

  return {
    set(on: boolean): void {
      const c = tuning.city;
      const now = ctx.currentTime;
      glide(level.gain, on ? 1 : 0, ctx, 1);
      roarTone.frequency.value = c.roarTone;
      roarLevel.gain.value = c.roar * 0.7;
      swellDepth.gain.value = c.roar * 0.3;
      humLevel.gain.value = c.neon;
      if (!on) return;
      for (const t of things) {
        if (t.next < now + 0.2) {
          if (t.next > now) t.play(t.next);
          t.next = Math.max(now, t.next) + t.gap() * around(0.5, 1.5);
        }
      }
    },
  };
}
