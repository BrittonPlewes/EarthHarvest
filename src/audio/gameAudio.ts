import { getArchetype } from '../config/npcs';
import { getPursuer } from '../config/pursuers';
import { RACE, RACE_MUSIC } from '../config/race';
import type { SimEvent } from '../core/events';
import type { GameSim } from '../core/sim';
import type { AwarenessLevel } from '../systems/npc/awareness';
import type { RaceSim } from '../systems/race';
import { isActive } from '../systems/vehicles';
import { alertFor } from '../ui/hud';
import { playAnimal, playGasp, playScream, playYelp } from './creatures';
import { tuning, type SoundEngine } from './engine';
import { createBeamDrone, createCrickets, createHum, createLiftWhistle, createWind, playCapture, playDrop } from './voices';
import { ABOARD, CITY, DESERT, MUSIC, OPENING, RACE_PIECE, TRIBUTE_PIECE, VALLEY, type Piece } from '../config/music';
import { INTRO } from '../config/intro';
import type { Biome } from '../config/level';
import { createCountryNight } from './country';
import { createAboard, playAirlock, playAirlockWarning, playFieldFails } from './aboard';
import { toSpare } from '../systems/containment';
import { playDoom, playRay, playWarble } from './hive';
import { createCityNight } from './cityNight';
import { createCrowd, createRally, createStage } from './festival';
import { glide } from './nodes';
import { createMusic, type Intensity } from './music';
import { playLose, playQuota, playRaceEnd, playRequest, playWin } from './stings';
import { playDive, createSiren, playChord, playCrackle, playCrash, playExplosion, playHit, playShot, playSplat } from './world';

type Parts = {
  hum: ReturnType<typeof createHum>;
  beam: ReturnType<typeof createBeamDrone>;
  lift: ReturnType<typeof createLiftWhistle>;
  wind: ReturnType<typeof createWind>;
  crickets: ReturnType<typeof createCrickets>;
  breeze: ReturnType<typeof createWind>;
  country: ReturnType<typeof createCountryNight>;
  city: ReturnType<typeof createCityNight>;
  aboard: ReturnType<typeof createAboard>;
  sirens: Array<ReturnType<typeof createSiren>>;
  /** The festival's stage, and how far the night's music steps back for it. */
  stage: ReturnType<typeof createStage>;
  /** The rodeo's stands. */
  crowd: ReturnType<typeof createCrowd>;
  /** A protest. */
  rally: ReturnType<typeof createRally>;
  dip: GainNode;
  /** The piece playing now, and every piece made so far. */
  music: ReturnType<typeof createMusic>;
  pieces: Map<Piece, ReturnType<typeof createMusic>>;
};

/** Each land's music. */
const PIECES: Record<Biome, Piece> = { desert: DESERT, rural: VALLEY, urban: CITY, orbit: ABOARD };

/** Turns what happens in the game into sound. Only reads the simulation; it never changes it. */
export function createGameAudio(engine: SoundEngine) {
  let parts: Parts | null = null;
  engine.whenStarted((ctx) => {
    const fx = engine.effects!;
    const air = engine.ambience!;
    const dip = ctx.createGain();
    dip.connect(engine.music!);
    parts = {
      hum: createHum(ctx, fx),
      beam: createBeamDrone(ctx, fx),
      lift: createLiftWhistle(ctx, fx),
      wind: createWind(ctx, air),
      crickets: createCrickets(ctx, air),
      breeze: createWind(ctx, air, 'breeze'),
      country: createCountryNight(ctx, air),
      city: createCityNight(ctx, air),
      aboard: createAboard(ctx, air),
      sirens: [],
      stage: createStage(ctx, engine.music!),
      crowd: createCrowd(ctx, air),
      rally: createRally(ctx, air),
      dip,
      music: createMusic(ctx, dip, DESERT),
      pieces: new Map(),
    };
    parts.pieces.set(DESERT, parts.music);
  });
  const quietSirens = (p: Parts): void => {
    for (const s of p.sirens) s.set(0, 0, false);
  };
  /** No festival here. */
  const quietStage = (p: Parts, ctx: AudioContext | null): void => {
    p.stage.set(false, 0, 0);
    p.crowd.set(false, 0, 0);
    p.rally.set(false, 0, 0, false);
    if (ctx) glide(p.dip.gain, 1, ctx, 0.5);
  };
  /** The stage of a festival, while it stands, and how close the ship is to it (0 to 1). */
  const stageOf = (sim: GameSim): { at: { x: number; z: number }; near: number } | null => {
    const s = sim.town.structures.find((st) => st.item.kind === 'stage' && !st.wrecked);
    if (!s) return null;
    const d = Math.hypot(s.pos.x - sim.ship.pos.x, s.pos.z - sim.ship.pos.z);
    return { at: s.pos, near: Math.max(0, 1 - d / tuning.stage.reach) };
  };
  let lastCheer = -10;
  const silence = (p: Parts): void => {
    p.beam.set(false);
    p.lift.set(false, 0, 1);
    quietSirens(p);
  };

  // What was heard last frame, so only changes make a sound.
  let night: GameSim | null = null;
  const levels = new Map<number, AwarenessLevel>();
  let held = new Set<number>();
  let lastGasp = 0;
  let lastChord = -10;
  let lastYelp = -100;
  /** A person (not an animal) left the beam this frame without being taken aboard. */
  let personLost = false;
  /** How far the opening's music has grown: 0 the first page, 2 the last. */
  let openingStage: Intensity = 0;
  /** The night that has ended: its music stays quiet behind the result. */
  let endedNight: GameSim | null = null;
  let raceEnded = false;
  /** The music steps back for a moment while a sting plays. */
  const duck = (ctx: AudioContext, sec: number, depth: number): void => {
    if (!engine.music || !engine.musicOn) return;
    const g = engine.music.gain;
    const now = ctx.currentTime;
    g.cancelScheduledValues(now);
    g.setTargetAtTime(tuning.mix.music * depth, now, 0.05);
    g.setTargetAtTime(tuning.mix.music, now + sec, 0.4);
  };
  /** When the music last had reason to be as intense as it is. */
  let heldSince = 0;

  /** Switches to `piece`. A night picks up at the intensity the last night's music had, the opening starts calm. */
  const use = (ctx: AudioContext, p: Parts, piece: Piece): void => {
    let music = p.pieces.get(piece);
    if (!music) {
      music = createMusic(ctx, p.dip, piece);
      p.pieces.set(piece, music);
    }
    if (music === p.music) return;
    const from = p.music;
    from.play(false);
    const fresh = (m: Piece): boolean => m === OPENING || m === RACE_PIECE;
    music.setIntensity(fresh(piece) || [...p.pieces].some(([k, v]) => v === from && fresh(k)) ? 0 : from.intensity);
    p.music = music;
  };

  /** Chased while pursuers can see the ship; noticed while heat is up or people nearby are suspicious. */
  const intensityOf = (sim: GameSim): Intensity => {
    const ship = sim.ship.pos;
    // On board, what counts is who is loose, and whether an airlock is about to open.
    const trap = sim.tribute;
    if (trap) return trap.phase === 'invited' || trap.phase === 'free' ? 0 : trap.phase === 'held' ? 1 : 2;
    const leak = sim.containment;
    if (leak) return leak.airlocks.some((a) => a.cycleSec !== null) || toSpare(leak) <= MUSIC.fewToSpare ? 2 : leak.cells.some((c) => c.open) ? 1 : 0;
    if (sim.pursuit.pursuers.some((p) => isActive(p) && p.sees && getPursuer(p.def).force !== 'nobody')) return 2;
    if (sim.pursuit.heat >= MUSIC.noticedHeat) return 1;
    const watched = sim.items.some(
      (i) =>
        i.kind === 'person' &&
        (i.npc.level === 'suspicious' || i.npc.level === 'alarmed' || i.npc.level === 'aware') &&
        Math.hypot(i.pos.x - ship.x, i.pos.z - ship.z) < MUSIC.noticedRange,
    );
    return watched ? 1 : 0;
  };
  /** Up at once, down only after the music has had no reason to stay up for a while. */
  const steer = (sim: GameSim, ctx: AudioContext, p: Parts): void => {
    const want = intensityOf(sim);
    const now = ctx.currentTime;
    if (want >= p.music.intensity) {
      heldSince = now;
      p.music.setIntensity(want);
    } else if (now - heldSince > MUSIC.holdSec) {
      heldSince = now;
      p.music.setIntensity((p.music.intensity - 1) as Intensity);
    }
  };

  /** Screams and gasps from people, noises from animals, sirens from cars. */
  const listen = (sim: GameSim, ctx: AudioContext, p: Parts): void => {
    if (sim !== night) {
      night = sim;
      levels.clear();
      held = new Set();
    }
    const fx = engine.effects!;
    const ship = sim.ship.pos;
    const now = ctx.currentTime;
    const voice = tuning.voice;
    // Taken up by the beam.
    const nowHeld = new Set<number>();
    for (const item of sim.beam.held) {
      nowHeld.add(item.id);
      if (held.has(item.id) || item.kind !== 'person') continue;
      const { species, rider, hive } = getArchetype(item.npc.archetype);
      if (species) playAnimal(ctx, fx, species);
      if (hive) playWarble(ctx, fx, item.id);
      else if (!species || rider) playScream(ctx, fx, item.id);
      // The crowd at the festival thinks it's part of the show.
      const stage = stageOf(sim);
      if (stage && now - lastCheer > 4 && Math.hypot(item.pos.x - stage.at.x, item.pos.z - stage.at.z) < tuning.stage.cheerRange) {
        lastCheer = now;
        p.stage.cheer();
      }
      // So does the crowd at the rodeo.
      const rodeo = sim.layout.rodeo;
      if (rodeo && now - lastCheer > 4 && Math.hypot(item.pos.x - rodeo.x, item.pos.z - rodeo.z) < tuning.crowd.cheerRange) {
        lastCheer = now;
        p.crowd.cheer();
      }
    }
    personLost = false;
    for (const id of held) {
      if (nowHeld.has(id)) continue;
      const item = sim.items.find((i) => i.id === id);
      if (item?.kind === 'person' && !item.npc.guard && !getArchetype(item.npc.archetype).species) personLost = true;
    }
    held = nowHeld;
    // Panicking nearby.
    for (const item of sim.items) {
      if (item.kind !== 'person' || item.npc.guard) continue;
      const was = levels.get(item.id);
      const level = item.npc.level;
      levels.set(item.id, level);
      if (level !== 'aware' || was === undefined || was === 'aware' || held.has(item.id)) continue;
      if (now - lastGasp < voice.gaspEvery || Math.hypot(item.pos.x - ship.x, item.pos.z - ship.z) > voice.hearing) continue;
      lastGasp = now;
      const species = getArchetype(item.npc.archetype).species;
      if (species) playAnimal(ctx, fx, species);
      else playGasp(ctx, fx, item.id);
      p.country.rouse();
    }
    // Sirens, the nearest few.
    const s = tuning.siren;
    const near = sim.pursuit.pursuers
      .filter((v) => isActive(v) && (getPursuer(v.def).force === 'police' || getPursuer(v.def).force === 'fbi'))
      .map((v) => ({ v, d: Math.hypot(v.pos.x - ship.x, v.pos.z - ship.z) }))
      .filter((n) => n.d < s.reach)
      .sort((a, b) => a.d - b.d)
      .slice(0, Math.round(s.most));
    while (p.sirens.length < near.length) p.sirens.push(createSiren(ctx, fx));
    p.sirens.forEach((siren, i) => {
      const n = near[i];
      if (!n) return siren.set(0, 0, false);
      siren.set(1 - n.d / s.reach, (n.v.pos.x - ship.x) / 40, getPursuer(n.v.def).force === 'fbi');
    });
  };

  return {
    /** Above the Earth: only the saucer's hum. */
    space(): void {
      if (!parts) return;
      engine.setPaused(false);
      if (engine.ctx) use(engine.ctx, parts, OPENING);
      parts.music.setIntensity(openingStage);
      parts.music.play(true);
      parts.music.update();
      parts.hum.set(true, 0);
      silence(parts);
      quietStage(parts, engine.ctx);
      parts.wind.set(false);
      parts.crickets.set(false, 0);
      parts.breeze.set(false);
      parts.country.set(false, 0);
      parts.city.set(false);
      parts.aboard.set(false);
    },
    /** A night, `active` while it is being played (not while a card is up). */
    night(sim: GameSim, active: boolean): void {
      if (!parts || !engine.ctx) return;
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
      const land = sim.level.biome;
      parts.wind.set(land === 'desert' || land === 'urban');
      parts.breeze.set(land === 'rural');
      parts.country.set(land === 'rural', sim.progress);
      parts.city.set(land === 'urban');
      parts.aboard.set(land === 'orbit' && sim.tribute?.phase !== 'free', sim.tribute ? sim.tribute.phase === 'fight' || sim.tribute.phase === 'doomed' : (sim.containment?.cells.some((c) => c.open) ?? false));
      parts.crickets.set(land !== 'urban' && land !== 'orbit', sim.progress);
      // A festival's stage plays on, and the night's music steps back as the ship comes close.
      const stage = stageOf(sim);
      if (stage) {
        parts.stage.set(true, stage.near, (stage.at.x - ship.pos.x) / 40);
        glide(parts.dip.gain, 1 - tuning.stage.dip * stage.near ** 1.5, engine.ctx, 0.5);
      } else quietStage(parts, engine.ctx);
      const protest = sim.layout.protest;
      if (protest) {
        const d = Math.hypot(protest.speaker.x - ship.pos.x, protest.speaker.z - ship.pos.z);
        const speaker = sim.items.find((i) => i.kind === 'person' && i.npc.archetype === 'organizer');
        const speaking = speaker?.kind === 'person' && speaker.npc.mode === 'walking' && speaker.npc.level !== 'aware' && Math.hypot(speaker.pos.x - protest.speaker.x, speaker.pos.z - protest.speaker.z) < 3;
        parts.rally.set(true, Math.max(0, 1 - d / tuning.rally.reach), (protest.speaker.x - ship.pos.x) / 40, speaking);
      }
      const rodeo = sim.layout.rodeo;
      if (rodeo) {
        const d = Math.hypot(rodeo.x - ship.pos.x, rodeo.z - ship.pos.z);
        parts.crowd.set(true, Math.max(0, 1 - d / tuning.crowd.reach), (rodeo.x - ship.pos.x) / 40);
      }
      // The land's own music, picking up at the same intensity.
      use(engine.ctx, parts, sim.tribute ? TRIBUTE_PIECE : PIECES[land]);
      if (sim === endedNight) {
        parts.music.play(false);
        return;
      }
      if (active) listen(sim, engine.ctx, parts);
      else quietSirens(parts);
      parts.music.play(true);
      if (active) steer(sim, engine.ctx, parts);
      parts.music.update();
    },
    /** The race along the road: full speed, and the sun coming up. */
    race(race: RaceSim): void {
      if (!parts) return;
      engine.setPaused(false);
      if (engine.ctx) use(engine.ctx, parts, RACE_PIECE);
      if (race.done) {
        // Crossing the line: the music gives way to a final chord.
        if (!raceEnded && engine.ctx && engine.music) {
          raceEnded = true;
          parts.music.play(false);
          playRaceEnd(engine.ctx, engine.music);
        }
      } else {
        raceEnded = false;
        parts.music.setIntensity(race.progress >= RACE_MUSIC.final ? 2 : race.progress >= RACE_MUSIC.building ? 1 : 0);
        parts.music.play(true);
        parts.music.update();
      }
      quietStage(parts, engine.ctx);
      parts.hum.set(true, 0.6 + 0.4 * Math.min(1, race.ship.speed / RACE.speed.end));
      parts.beam.set(race.beam.on && !race.done);
      parts.lift.set(false, 0, 1);
      quietSirens(parts);
      parts.wind.set(true);
      parts.crickets.set(false, 1);
      parts.breeze.set(false);
      parts.country.set(false, 1);
      parts.city.set(false);
      parts.aboard.set(false);
    },
    /** A card is up: the engine sounds stop and the air carries on more quietly. */
    pause(): void {
      engine.setPaused(true);
      if (parts) {
        quietSirens(parts);
        parts.music.update();
      }
    },
    /** The hive's monitor comes on. Plays on the master, since effects are hushed while a card is up. */
    transmission(monitor = ''): void {
      // The opening grows with each page: "Incoming transmission 2/4".
      const page = /(\d+)\/(\d+)/.exec(monitor);
      openingStage = page ? (page[1] === page[2] ? 2 : Number(page[1]) > 1 ? 1 : 0) : 1;
      const ctx = engine.ctx;
      if (!ctx || !engine.master) return;
      playCrackle(ctx, engine.master);
      // The music dips under the crackle.
      if (engine.music && engine.musicOn) {
        const g = engine.music.gain;
        const now = ctx.currentTime;
        g.cancelScheduledValues(now);
        g.setTargetAtTime(tuning.mix.music * 0.45, now, 0.05);
        g.setTargetAtTime(tuning.mix.music, now + 0.7, 0.5);
      }
    },
    /** Descend: the saucer dives to the Earth. */
    dive(): void {
      if (engine.ctx && engine.effects) playDive(engine.ctx, engine.effects, INTRO.dive.sec);
    },
    notify(events: readonly SimEvent[]): void {
      const ctx = engine.ctx;
      const fx = engine.effects;
      if (!ctx || !fx) return;
      for (const e of events) {
        switch (e.type) {
          case 'captured':
            playCapture(ctx, fx);
            break;
          case 'ended':
            endedNight = night;
            if (engine.music) {
              parts?.music.play(false);
              (e.won ? playWin : playLose)(ctx, engine.music, ctx.currentTime + (e.won ? 0.2 : 0.8));
            }
            break;
          case 'quota-met':
            duck(ctx, 1.2, 0.4);
            if (engine.music) playQuota(ctx, engine.music);
            break;
          case 'cell-failed':
            playFieldFails(ctx, fx);
            break;
          case 'airlock-cycling':
            playAirlockWarning(ctx, fx);
            break;
          case 'escaped':
            playAirlock(ctx, fx);
            break;
          case 'request-done':
            duck(ctx, 0.8, 0.5);
            if (engine.music) playRequest(ctx, engine.music);
            break;
          case 'dropped':
            playDrop(ctx, fx);
            if (personLost && ctx.currentTime - lastYelp > tuning.voice.yelpEvery && Math.random() < tuning.voice.yelpChance) {
              lastYelp = ctx.currentTime;
              playYelp(ctx, fx, ctx.currentTime + 0.1);
            }
            break;
          case 'trap-sprung':
            playFieldFails(ctx, fx);
            break;
          case 'airlock-cracked':
            playAirlockWarning(ctx, fx, ctx.currentTime + 0.5);
            break;
          case 'airlock-blown':
            playExplosion(ctx, fx);
            playAirlock(ctx, fx, ctx.currentTime + 0.1);
            break;
          case 'rumble':
            playCrash(ctx, fx, false);
            break;
          case 'mothership-exploded':
            duck(ctx, 3, 0.2);
            playDoom(ctx, fx);
            break;
          case 'shot-fired':
            (e.ray ? playRay : playShot)(ctx, fx);
            break;
          case 'ship-hit':
            playHit(ctx, fx);
            break;
          case 'shot-down':
            playExplosion(ctx, fx);
            break;
          case 'vehicle-damaged':
          case 'structure-damaged':
            playCrash(ctx, fx, false);
            break;
          case 'vehicle-wrecked':
            playCrash(ctx, fx, true);
            break;
          case 'structure-wrecked':
            if (e.blast) playExplosion(ctx, fx);
            else playCrash(ctx, fx, true);
            break;
          case 'tank-burst':
            if (e.spill === 'fire') playExplosion(ctx, fx);
            else playSplat(ctx, fx);
            break;
        }
        // The hive's warnings come with its chord, not too often.
        if (alertFor(e) && ctx.currentTime - lastChord > 2) {
          lastChord = ctx.currentTime;
          playChord(ctx, fx);
        }
      }
    },
  };
}
