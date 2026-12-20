import './ui/style.css';
import { LANDS } from './config/level';
import { DISGUISES, type DisguiseId } from './config/disguises';
import { EXTRAS } from './config/progression';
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
import { createDebugOverlay } from './ui/debugOverlay';
import { createHud } from './ui/hud';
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

async function start(): Promise<void> {
  await initPhysics();
  const params = new URLSearchParams(location.search);
  // `?seed=` forces one map for testing, whatever the night.
  const forced = Number(params.get('seed') ?? NaN);
  // `?land=rural` does the same for the kind of land.
  const land = LANDS.find((l) => l.level.biome === params.get('land'));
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

  let sim = createNight();
  let playing = false;
  renderer.setLevel(sim);
  hud.setVisible(false);

  const playNight = (): void => {
    sim.dispose();
    sim = createNight();
    renderer.setLevel(sim);
    playing = true;
    hud.clearToast();
    hud.setVisible(true);
  };
  const finish = (): void => {
    playing = false;
    hud.setVisible(false);
    const won = sim.status === 'won';
    const earned = earnings(sim.deliveredValue, sim.level.quota, won, won ? sim.extraCredits : 0);
    // Saved right away, so closing the game on the result screen loses nothing.
    keep(afterNight(progress, earned, won, sim.finds));
    const { level, isNew, place } = landOf(progress.night);
    screens.result(sim, earned, { place, newLand: won && isNew ? level.name : null, saved: canSave }, playNight);
  };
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
  const startOver = (): void => {
    keep(newProgress(Date.now() % 1_000_000));
    playNight();
  };
  if (saved && (saved.night > 1 || saved.credits > 0)) screens.welcomeBack(saved, playNight, startOver);
  else screens.title(playNight);

  const advance = createFixedStepper(() => {
    if (!playing) return;
    const input = combineInputs(inputs);
    sim.step({ move: screenToWorld(input.move, VIEW.camera.yaw), beam: input.beam, drop: input.drop, disguise: input.disguise });
  });

  let last = performance.now();
  const frame = (now: number): void => {
    requestAnimationFrame(frame);
    const dt = Math.max(0, (now - last) / 1000);
    last = now;
    const alpha = advance(dt);
    // Before drawing, because changing the resolution empties the picture.
    if (playing) renderer.keepSmooth(dt);
    renderer.render(sim, playing ? alpha : 1, Math.min(dt, 0.1));
    hud.update(sim, (p) => renderer.bearingTo(p));
    const events = sim.drainEvents();
    hud.notify(events);
    debug.update(sim, dt);
    if (playing && sim.status !== 'playing') finish();
    else if (events.some((e) => e.type === 'orders')) openShop();
  };
  requestAnimationFrame(frame);

  // Lets automated play-tests inspect the game. Left out of production builds.
  if (import.meta.env.DEV) Object.assign(window, { __ufo: { get sim() { return sim; } } });
}

start().catch((err: unknown) => {
  console.error(err);
  screens.error(err instanceof Error ? err.message : 'Unknown error');
});
