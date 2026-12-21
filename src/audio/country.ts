import { tuning } from './engine';
import { around, envelope, filter, gain, glide, noiseBurst, tone } from './nodes';

/**
 * Night in the valley: frogs, an owl and far-off dogs, each calling now and then from its own side.
 * Set every frame; calls are scheduled a moment ahead.
 */
export function createCountryNight(ctx: AudioContext, out: AudioNode) {
  const level = gain(ctx, 0);
  level.connect(out);
  const side = (): StereoPannerNode => {
    const p = ctx.createStereoPanner();
    p.pan.value = around(-0.85, 0.85);
    p.connect(level);
    return p;
  };
  const frogs: Array<{ next: number; pan: StereoPannerNode; tune: number }> = [];
  let owlAt = ctx.currentTime + around(4, 12);
  let dogAt = ctx.currentTime + around(6, 15);

  const croak = (at: number, pan: AudioNode, tune: number): void => {
    const f = tuning.frogs;
    const voice = tone(ctx, 'sawtooth', f.pitch * tune, at, f.length);
    voice.frequency.linearRampToValueAtTime(f.pitch * tune * 0.85, at + f.length);
    // The rattle: the sound switched on and off very quickly.
    const rattle = tone(ctx, 'square', f.rattle, at, f.length);
    const gate = gain(ctx, 0.5);
    rattle.connect(gain(ctx, 0.5)).connect(gate.gain);
    voice.connect(filter(ctx, 'bandpass', 650 * tune, 3)).connect(gate).connect(envelope(ctx, at, f.volume * 4, 0.02, f.length)).connect(pan);
  };
  const hoot = (at: number, pan: AudioNode): void => {
    const o = tuning.owl;
    // hoo ... hoo-hoo
    for (const [dt, sec, drop] of [[0, 0.45, 0.88], [0.75, 0.22, 0.95], [1.02, 0.5, 0.85]] as const) {
      const t = at + dt;
      const v = tone(ctx, 'sine', o.pitch, t, sec);
      v.frequency.setValueAtTime(o.pitch * 0.94, t);
      v.frequency.linearRampToValueAtTime(o.pitch, t + 0.06);
      v.frequency.exponentialRampToValueAtTime(o.pitch * drop, t + sec);
      v.connect(envelope(ctx, t, o.volume, 0.07, sec)).connect(pan);
      noiseBurst(ctx, t, sec).connect(filter(ctx, 'bandpass', o.pitch, 8)).connect(envelope(ctx, t, o.volume * 0.6, 0.07, sec)).connect(pan);
    }
  };
  const bark = (at: number, pan: AudioNode): void => {
    const d = tuning.dogs;
    const barks = 2 + Math.floor(Math.random() * 3);
    const pitch = d.pitch * around(0.8, 1.25);
    // Far off: muffled, with a little echo from the hills.
    const far = filter(ctx, 'lowpass', 1300, 0.7);
    far.connect(pan);
    const echo = ctx.createDelay(1);
    echo.delayTime.value = 0.32;
    far.connect(echo).connect(gain(ctx, 0.25)).connect(pan);
    for (let k = 0; k < barks; k++) {
      const t = at + k * around(0.28, 0.45);
      const v = tone(ctx, 'sawtooth', pitch, t, 0.14);
      v.frequency.setValueAtTime(pitch * 1.25, t);
      v.frequency.exponentialRampToValueAtTime(pitch * 0.7, t + 0.12);
      v.connect(filter(ctx, 'bandpass', 900, 2)).connect(envelope(ctx, t, d.volume * 3, 0.006, 0.12)).connect(far);
      noiseBurst(ctx, t, 0.1).connect(filter(ctx, 'bandpass', 1400, 1)).connect(envelope(ctx, t, d.volume, 0.004, 0.08)).connect(far);
    }
  };

  return {
    /** `night` is the share of the night gone: frogs and the owl quieten toward dawn, like the crickets. */
    set(on: boolean, night: number): void {
      const now = ctx.currentTime;
      const c = tuning.crickets;
      const dawn = Math.min(1, Math.max(0, (night - c.quietFrom) / Math.max(0.01, c.quietBy - c.quietFrom)));
      glide(level.gain, on ? 1 - dawn * 0.8 : 0, ctx, 1);
      if (!on) return;
      const horizon = now + 0.2;
      const f = tuning.frogs;
      while (frogs.length < Math.round(f.count)) frogs.push({ next: now + around(0, f.gap * 2), pan: side(), tune: around(0.8, 1.25) });
      for (const frog of frogs) {
        while (frog.next < horizon) {
          if (frog.next > now && dawn < 1) croak(frog.next, frog.pan, frog.tune);
          frog.next += f.gap * around(0.5, 1.5);
        }
      }
      if (owlAt < horizon) {
        if (owlAt > now && dawn < 1) hoot(owlAt, side());
        owlAt = Math.max(now, owlAt) + tuning.owl.gap * around(0.5, 1.5);
      }
      if (dogAt < horizon) {
        if (dogAt > now) bark(dogAt, side());
        dogAt = Math.max(now, dogAt) + tuning.dogs.gap * around(0.5, 1.5);
      }
    },
    /** Someone nearby panicked: the dogs bark sooner. */
    rouse(): void {
      const soon = ctx.currentTime + around(0.6, 2) + tuning.dogs.gap * tuning.dogs.roused * Math.random();
      dogAt = Math.min(dogAt, soon);
    },
  };
}
