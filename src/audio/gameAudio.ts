import { RACE } from '../config/race';
import type { SimEvent } from '../core/events';
import type { GameSim } from '../core/sim';
import type { RaceSim } from '../systems/race';
import type { SoundEngine } from './engine';
import { createBeamDrone, createCrickets, createHum, createLiftWhistle, createWind, playCapture, playDrop } from './voices';

type Parts = {
  hum: ReturnType<typeof createHum>;
  beam: ReturnType<typeof createBeamDrone>;
  lift: ReturnType<typeof createLiftWhistle>;
  wind: ReturnType<typeof createWind>;
  crickets: ReturnType<typeof createCrickets>;
};

/** Turns what happens in the game into sound. Only reads the simulation; it never changes it. */
export function createGameAudio(engine: SoundEngine) {
  let parts: Parts | null = null;
  engine.whenStarted((ctx) => {
    const fx = engine.effects!;
    const air = engine.ambience!;
    parts = {
      hum: createHum(ctx, fx),
      beam: createBeamDrone(ctx, fx),
      lift: createLiftWhistle(ctx, fx),
      wind: createWind(ctx, air),
      crickets: createCrickets(ctx, air),
    };
  });
  const silence = (p: Parts): void => {
    p.beam.set(false);
    p.lift.set(false, 0, 1);
  };

  return {
    /** Above the Earth: only the saucer's hum. */
    space(): void {
      if (!parts) return;
      engine.setPaused(false);
      parts.hum.set(true, 0);
      silence(parts);
      parts.wind.set(false);
      parts.crickets.set(false, 0);
    },
    /** A night, `active` while it is being played (not while a card is up). */
    night(sim: GameSim, active: boolean): void {
      if (!parts) return;
      engine.setPaused(!active);
      const { ship, beam } = sim;
      const speed = Math.hypot(ship.vel.x, ship.vel.z) / ship.stats.maxSpeed;
      parts.hum.set(true, speed);
      parts.beam.set(active && beam.on);
      const t = beam.target;
      let height = 0;
      if (t) {
        const ground = sim.terrain.heightAt(t.pos.x, t.pos.z);
        height = (t.pos.y - ground) / Math.max(1, ship.pos.y - ground);
      }
      parts.lift.set(active && beam.phase === 'lifting' && !beam.blocked && t !== null, height, beam.stability);
      parts.wind.set(true);
      parts.crickets.set(sim.level.biome !== 'urban', sim.progress);
    },
    /** The race along the road: full speed, and the sun coming up. */
    race(race: RaceSim): void {
      if (!parts) return;
      engine.setPaused(false);
      parts.hum.set(true, 0.6 + 0.4 * Math.min(1, race.ship.speed / RACE.speed.end));
      parts.beam.set(race.beam.on && !race.done);
      parts.lift.set(false, 0, 1);
      parts.wind.set(true);
      parts.crickets.set(false, 1);
    },
    /** A card is up: the engine sounds stop and the air carries on more quietly. */
    pause(): void {
      engine.setPaused(true);
    },
    notify(events: readonly SimEvent[]): void {
      const ctx = engine.ctx;
      if (!ctx || !engine.effects) return;
      for (const e of events) {
        if (e.type === 'captured') playCapture(ctx, engine.effects);
        else if (e.type === 'dropped') playDrop(ctx, engine.effects);
      }
    },
  };
}
