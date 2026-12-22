import { INTRO } from './config/intro';
import { SoundEngine } from './audio/engine';
import { createGameAudio } from './audio/gameAudio';
import { createSoundLab } from './ui/soundLab';
import './ui/style.css';
import { isAboard, LANDS } from './config/level';
import { DISGUISES, type DisguiseId } from './config/disguises';
import { EXTRAS } from './config/progression';
import { RACE_VIEW } from './config/race';
import { VIEW } from './config/view';
import { createFixedStepper } from './core/loop';
import { browserStore, loadGame, saveGame } from './core/save';
import { GameSim } from './core/sim';
import { combineInputs, screenToWorld } from './input/InputState';
import { createKeyboardInput } from './input/keyboard';
import { createTouchInput } from './input/touch';
import { initPhysics } from './physics/physics';
import { GameRenderer } from './render/gameRenderer';
import {
  afterNight,
  buy,
  buyExtra,
  chooseDisguise,
  earnings,
  landFor,
  newProgress,
  nightLevel,
  nightSeed,
  shipStats,
  trialProgress,
  type Progress,
} from './systems/progression';
import { RaceSim } from './systems/race';
import { planSigns } from './systems/roadSigns';
import { createDebugOverlay } from './ui/debugOverlay';
import { createHud } from './ui/hud';
import { createRaceHud } from './ui/raceHud';
import { createScreens, type ItemId } from './ui/screens';

const isExtra = (id: ItemId): id is keyof typeof EXTRAS => id in EXTRAS;
const isDisguise = (id: ItemId): id is DisguiseId => id in DISGUISES;
/** Returns the progress after buying something, or null if that isn't possible. */
const purchase = (p: Progress, id: ItemId): Progress | null => (isDisguise(id) ? chooseDisguise(p, id) : isExtra(id) ? buyExtra(p, id) : buy(p, id));

function byId<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing #${id} in index.html`);
  return el as T;
}

const screens = createScreens(byId('screen'));

/** Fades the picture in from a flat color, after the dive from space. */
function fadeIn(color: number): void {
  const cover = document.createElement('div');
  cover.style.cssText = `position:fixed;inset:0;pointer-events:none;background:#${color.toString(16).padStart(6, '0')}`;
  document.body.append(cover);
  cover.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 900, easing: 'ease-out' }).finished.finally(() => cover.remove());
}

async function start(): Promise<void> {
  const params = new URLSearchParams(location.search);
  const sound = new SoundEngine();
  // `?sounds` opens the sound test page instead of the game.
  if (params.has('sounds')) {
    const lab = document.createElement('div');
    document.body.append(lab);
    createSoundLab(lab, sound);
    return;
  }
  await initPhysics();
  // `?seed=` forces one map for testing, whatever the night.
  const forced = Number(params.get('seed') ?? NaN);
  // `?land=rural` does the same for the kind of land.
  const land = LANDS.find((l) => (l.id ?? l.level.biome) === params.get('land'));
  const landOf = (night: number): ReturnType<typeof landFor> => (land ? { level: land.level, isNew: false, place: land.places[0]! } : landFor(night));
  const store = browserStore();
  const saved = loadGame(store);
  // `?night=6` tries out a night with the ship you might have by then. Nothing is saved.
  const tryNight = Math.trunc(Number(params.get('night') ?? 0));
  const trying = tryNight >= 1;
  let progress = trying ? trialProgress(tryNight, Date.now() % 1_000_000) : saved ?? newProgress(Date.now() % 1_000_000);
  let canSave = true;
  const keep = (p: Progress): void => {
    progress = p;
    if (!trying) canSave = saveGame(store, p);
  };
  const createNight = (): GameSim =>
    new GameSim(
      nightLevel(landOf(progress.night).level, progress.night),
      Number.isFinite(forced) ? Math.trunc(forced) : nightSeed(progress),
      shipStats(progress.upgrades, progress.extras),
      progress.finds,
      progress.disguise,
    );

  const renderer = new GameRenderer(byId<HTMLCanvasElement>('view'));
  const inputs = [createKeyboardInput(window), createTouchInput(byId('touch'))];
  const hud = createHud(byId('hud'));
  const debug = createDebugOverlay(renderer, params.has('debug'));
  const audio = createGameAudio(sound);
  byId('screen').addEventListener('transmission', (e) => audio.transmission(String((e as CustomEvent).detail ?? '')));
  // The sound switch in the HUD, and M on the keyboard.
  const soundButton = byId('hud').querySelector<HTMLButtonElement>('[data-id="sound"]')!;
  const showSound = (): void => {
    soundButton.querySelector('b')!.textContent = sound.muted ? 'Off' : 'On';
    soundButton.setAttribute('aria-pressed', String(!sound.muted));
  };
  const toggleSound = (): void => {
    sound.setMuted(!sound.muted);
    showSound();
  };
  const musicButton = byId('hud').querySelector<HTMLButtonElement>('[data-id="music"]')!;
  const showMusic = (): void => {
    musicButton.querySelector('b')!.textContent = sound.musicOn ? 'On' : 'Off';
    musicButton.setAttribute('aria-pressed', String(sound.musicOn));
  };
  const toggleMusic = (): void => {
    sound.setMusic(!sound.musicOn);
    showMusic();
  };
  soundButton.addEventListener('click', toggleSound);
  musicButton.addEventListener('click', toggleMusic);
  window.addEventListener('keydown', (e) => {
    if (e.key === 'm' || e.key === 'M') toggleSound();
    if (e.key === 'n' || e.key === 'N') toggleMusic();
  });
  showSound();
  showMusic();

  let sim = createNight();
  let playing = false;
  /** While the ship comes up the road, before the night starts. The beam button cuts it short, once it has been let go. */
  let arriving = false;
  let canHurry = false;
  let race: RaceSim | null = null;
  /** Seconds since the finish line, while the ship flies on into the distance. */
  let sinceFinish = 0;
  renderer.setLevel(sim);
  hud.setVisible(false);

  const startNight = (): void => {
    arriving = false;
    playing = true;
    hud.setVisible(true);
  };
  const playNight = (): void => {
    sim.dispose();
    sim = createNight();
    renderer.setLevel(sim);
    hud.clearToast();
    startNight();
  };
  /** The same, but first the ship comes up the road. Not for another try at the same night. */
  const enterNight = (): void => {
    renderer.setIntro(false);
    document.body.classList.remove('in-intro');
    playNight();
    renderer.arrive(sim);
    // On board the mothership there is no road to come in by.
    if (!renderer.arriving) return fadeIn(INTRO.space);
    playing = canHurry = false;
    arriving = true;
    hud.setVisible(false);
  };
  const finish = (): void => {
    playing = false;
    hud.setVisible(false);
    const won = sim.status === 'won';
    const earned = earnings(sim.deliveredValue, sim.containment ? sim.deliveredValue : sim.level.quota, won, won ? sim.extraCredits : 0);
    // Saved right away, so closing the game on the result screen loses nothing.
    keep(afterNight(progress, earned, won, sim.finds));
    const { level, isNew, place } = landOf(progress.night);
    screens.result(sim, earned, { place, newLand: won && isNew ? level.name : null, saved: canSave, recalled: isAboard(level), tribute: level.tribute !== undefined }, won ? enterNight : playNight, playRace);
  };
  /** The road to the night that comes next. Whatever happens there, that night is safe already. */
  const playRace = (): void => {
    const { place, level } = landOf(progress.night);
    const seed = nightSeed(progress);
    race = new RaceSim(seed, progress.night);
    sinceFinish = 0;
    renderer.setRace(race, seed, { from: landOf(Math.max(1, progress.night - 1)).level.biome, to: level.biome }, planSigns(race.road.obstacles, progress.night, seed));
    raceHud.show(place);
  };
  /** Pays what was won so far. */
  const endRace = (): RaceSim | null => {
    const ended = race;
    if (!ended) return null;
    race = null;
    raceHud.hide();
    if (ended.bonus > 0) keep({ ...progress, credits: progress.credits + ended.bonus });
    return ended;
  };
  const leaveRace = (): void => {
    enterNight();
    renderer.setRace(null);
  };
  const raceHud = createRaceHud(byId('race'), () => {
    if (endRace()) leaveRace();
  });
  /** The workshop is on board the mothership. Time stands still in there. */
  const openShop = (): void => {
    playing = false;
    hud.setVisible(false);
    screens.shop(progress, sim, (id) => {
      const after = purchase(progress, id);
      if (after) keep(after);
      return after;
    }, () => {
      const { beamWidth } = sim.ship.stats;
      sim.refit(shipStats(progress.upgrades, progress.extras), progress.disguise);
      // The size of the beam is built into how the ship looks.
      if (sim.ship.stats.beamWidth !== beamWidth) renderer.setLevel(sim);
      playing = true;
      hud.setVisible(true);
    });
  };
  /** The trap in the great hall. Those who try again know what is coming, so it is only told once. */
  let toldTribute = false;
  const payTribute = (): void => {
    if (toldTribute) return;
    toldTribute = true;
    playing = false;
    hud.setVisible(false);
    screens.tribute(() => {
      playing = true;
      hud.setVisible(true);
    });
  };
  // `?race` goes straight to the race before the night, for trying it out.
  if (params.has('race') && !isAboard(landOf(progress.night).level)) playRace();
  else {
    // The opening picture stays behind the first card.
    renderer.setIntro(true);
    document.body.classList.add('in-intro');
    // Descend sends the saucer down to the Earth first; the night comes when it gets there.
    const descend = (): void => {
      // Nothing to dive to if the night is up here.
      if (isAboard(landOf(progress.night).level)) return enterNight();
      audio.dive();
      renderer.descendIntro();
    };
    const startOver = (): void => {
      keep(newProgress(Date.now() % 1_000_000));
      descend();
    };
    if (saved && (saved.night > 1 || saved.credits > 0)) screens.welcomeBack(saved, descend, startOver);
    else screens.title(descend);
  }

  const advance = createFixedStepper(() => {
    if (!playing && !race) return;
    const input = combineInputs(inputs);
    if (race) return race.step(input);
    sim.step({ move: screenToWorld(input.move, VIEW.camera.yaw), beam: input.beam, drop: input.drop, disguise: input.disguise });
  });

  let showingRoad = false;
  let last = performance.now();
  const frame = (now: number): void => {
    requestAnimationFrame(frame);
    const dt = Math.max(0, (now - last) / 1000);
    last = now;
    const alpha = advance(dt);
    if (race) {
      if (!race.done) renderer.keepSmooth(dt);
      renderer.renderRace(alpha, Math.min(dt, 0.1));
      audio.race(race);
      raceHud.update(race);
      raceHud.notify(race.drainEvents(), race);
      if (race.done && (sinceFinish += dt) > RACE_VIEW.outroSec) {
        const ended = endRace();
        // The last picture of the road stays behind the card.
        if (ended) screens.arrived(ended, landOf(progress.night).place, leaveRace);
        showingRoad = true;
      }
      return;
    }
    if (renderer.showingIntro) {
      renderer.renderIntro(Math.min(dt, 0.1));
      audio.space();
      if (renderer.introLanded) {
        enterNight();
        fadeIn(INTRO.dive.flash);
      }
      return;
    }
    if (showingRoad && !playing && !arriving) return audio.pause();
    showingRoad = false;
    if (arriving) {
      const { beam } = combineInputs(inputs);
      if (beam && canHurry) renderer.endArrival();
      canHurry ||= !beam;
      renderer.render(sim, 1, Math.min(dt, 0.1));
      audio.night(sim, true);
      // The title and all other messages wait until it is there.
      if (!renderer.arriving) startNight();
      return;
    }
    // Before drawing, because changing the resolution empties the picture.
    if (playing) renderer.keepSmooth(dt);
    renderer.render(sim, playing ? alpha : 1, Math.min(dt, 0.1));
    hud.update(sim, (p) => renderer.bearingTo(p));
    const events = sim.drainEvents();
    hud.notify(events);
    renderer.notify(events);
    audio.night(sim, playing);
    audio.notify(events);
    debug.update(sim, dt);
    if (playing && sim.status !== 'playing') finish();
    else if (events.some((e) => e.type === 'orders')) openShop();
    else if (events.some((e) => e.type === 'tribute-paid')) payTribute();
  };
  requestAnimationFrame(frame);

  // Lets automated play-tests inspect the game. Left out of production builds.
  if (import.meta.env.DEV) Object.assign(window, { __ufo: { get sim() { return sim; }, get race() { return race; } } });
}

start().catch((err: unknown) => {
  console.error(err);
  screens.error(err instanceof Error ? err.message : 'Unknown error');
});
