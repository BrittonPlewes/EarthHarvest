import './ui/style.css';
import { PROTOTYPE_LEVEL } from './config/level';
import { VIEW } from './config/view';
import { createFixedStepper } from './core/loop';
import { GameSim } from './core/sim';
import { combineInputs, screenToWorld } from './input/InputState';
import { createKeyboardInput } from './input/keyboard';
import { createTouchInput } from './input/touch';
import { initPhysics } from './physics/physics';
import { GameRenderer } from './render/gameRenderer';
import { createDebugOverlay } from './ui/debugOverlay';
import { createHud } from './ui/hud';
import { createScreens } from './ui/screens';

function byId<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing #${id} in index.html`);
  return el as T;
}

const screens = createScreens(byId('screen'));

async function start(): Promise<void> {
  await initPhysics();
  const params = new URLSearchParams(location.search);
  const seedParam = Number(params.get('seed') ?? 1);
  let seed = Number.isFinite(seedParam) ? Math.trunc(seedParam) : 1;

  const renderer = new GameRenderer(byId<HTMLCanvasElement>('view'));
  const inputs = [createKeyboardInput(window), createTouchInput(byId('touch'))];
  const hud = createHud(byId('hud'), () => sim.finishEarly());
  const debug = createDebugOverlay(renderer, params.has('debug'));

  let sim = new GameSim(PROTOTYPE_LEVEL, seed);
  let playing = false;
  renderer.setLevel(sim);
  hud.setVisible(false);

  const newLevel = (): void => {
    sim.dispose();
    sim = new GameSim(PROTOTYPE_LEVEL, seed);
    renderer.setLevel(sim);
    play();
  };
  const play = (): void => {
    playing = true;
    hud.clearToast();
    hud.setVisible(true);
  };
  const finish = (): void => {
    playing = false;
    hud.setVisible(false);
    screens.result(sim, () => {
      if (sim.status === 'won') seed++; // a new map after a win, the same one on a retry
      newLevel();
    });
  };
  screens.title(PROTOTYPE_LEVEL.quota, play);

  const advance = createFixedStepper(() => {
    if (!playing) return;
    const input = combineInputs(inputs);
    sim.step({ move: screenToWorld(input.move, VIEW.camera.yaw), beam: input.beam });
  });

  let last = performance.now();
  const frame = (now: number): void => {
    requestAnimationFrame(frame);
    const dt = Math.max(0, (now - last) / 1000);
    last = now;
    const alpha = advance(dt);
    renderer.render(sim, playing ? alpha : 1, Math.min(dt, 0.1));
    hud.update(sim, (p) => renderer.toScreen(p));
    hud.notify(sim.drainEvents());
    debug.update(sim, dt);
    if (playing && sim.status !== 'playing') finish();
  };
  requestAnimationFrame(frame);

  // Lets automated play-tests inspect the game. Left out of production builds.
  if (import.meta.env.DEV) Object.assign(window, { __ufo: { get sim() { return sim; } } });
}

start().catch((err: unknown) => {
  console.error(err);
  screens.error(err instanceof Error ? err.message : 'Unknown error');
});
