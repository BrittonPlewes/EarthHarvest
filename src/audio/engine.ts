import { SOUNDS, type SoundSettings } from '../config/sounds';

const KEY = 'earth-harvest-sound';

/** A copy of the settings that the sound test page can change while sounds play. */
export const tuning: SoundSettings = JSON.parse(JSON.stringify(SOUNDS)) as SoundSettings;

/**
 * The browser's sound engine, started on the first tap or key press (browsers, and phones above all, refuse sound before that).
 * Everything goes through three groups, ambience, effects and music, so each can be turned down on its own.
 */
export class SoundEngine {
  ctx: AudioContext | null = null;
  master: GainNode | null = null;
  ambience: GainNode | null = null;
  effects: GainNode | null = null;
  music: GainNode | null = null;
  muted = false;
  /** Music can be turned off on its own, keeping the other sounds. */
  musicOn = true;
  volume: number = SOUNDS.mix.volume;
  private readonly started: Array<(ctx: AudioContext) => void> = [];

  constructor() {
    try {
      const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as { muted?: unknown; volume?: unknown; music?: unknown } | null;
      if (typeof saved?.muted === 'boolean') this.muted = saved.muted;
      if (typeof saved?.music === 'boolean') this.musicOn = saved.music;
      if (typeof saved?.volume === 'number') this.volume = Math.min(1, Math.max(0, saved.volume));
    } catch {
      // storage blocked or unreadable: keep the defaults
    }
    const start = (): void => this.start();
    for (const type of ['pointerdown', 'keydown', 'touchend'] as const) window.addEventListener(type, start, { capture: true });
  }

  /** Runs now if sound has started, or else as soon as it does. */
  whenStarted(run: (ctx: AudioContext) => void): void {
    if (this.ctx) run(this.ctx);
    else this.started.push(run);
  }

  private start(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.connect(ctx.destination);
    this.ambience = ctx.createGain();
    this.effects = ctx.createGain();
    this.ambience.connect(this.master);
    this.effects.connect(this.master);
    this.music = ctx.createGain();
    this.music.connect(this.master);
    this.applyVolume();
    void ctx.resume();
    for (const run of this.started.splice(0)) run(ctx);
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    this.applyVolume();
    this.keep();
  }
  setMusic(on: boolean): void {
    this.musicOn = on;
    this.applyVolume();
    this.keep();
  }
  setVolume(volume: number): void {
    this.volume = Math.min(1, Math.max(0, volume));
    this.applyVolume();
    this.keep();
  }
  /** `paused` while a card is up: the engine sounds stop and the night carries on more quietly. */
  setPaused(paused: boolean): void {
    if (!this.ctx || !this.ambience || !this.effects) return;
    const t = this.ctx.currentTime;
    this.ambience.gain.setTargetAtTime(tuning.mix.ambience * (paused ? tuning.mix.pausedAmbience : 1), t, 0.3);
    this.effects.gain.setTargetAtTime(paused ? 0 : tuning.mix.effects, t, 0.15);
  }

  applyVolume(): void {
    if (!this.ctx || !this.master || !this.ambience || !this.effects) return;
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(this.muted ? 0 : this.volume, t, 0.05);
    this.ambience.gain.setTargetAtTime(tuning.mix.ambience, t, 0.05);
    this.effects.gain.setTargetAtTime(tuning.mix.effects, t, 0.05);
    this.music?.gain.setTargetAtTime(this.musicOn ? tuning.mix.music : 0, t, 0.3);
  }

  private keep(): void {
    try {
      localStorage.setItem(KEY, JSON.stringify({ muted: this.muted, volume: this.volume, music: this.musicOn }));
    } catch {
      // not kept, but still works for this visit
    }
  }
}
