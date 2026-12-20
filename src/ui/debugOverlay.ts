import type { GameSim } from '../core/sim';
import type { GameRenderer } from '../render/gameRenderer';

/** F3 shows performance numbers, F4 shows the physics wireframe. `?debug` starts with numbers on. */
export function createDebugOverlay(renderer: GameRenderer, startVisible: boolean) {
  const box = document.createElement('pre');
  box.className = 'debug';
  box.hidden = !startVisible;
  document.body.append(box);
  window.addEventListener('keydown', (e) => {
    if (e.code !== 'F3' && e.code !== 'F4') return;
    e.preventDefault();
    if (e.code === 'F3') box.hidden = !box.hidden;
    else renderer.togglePhysicsWireframe();
  });
  let frames = 0;
  let seconds = 0;
  return {
    update(sim: GameSim, dt: number): void {
      frames++;
      seconds += dt;
      if (seconds < 0.5) return;
      if (!box.hidden) {
        const { drawCalls, triangles, sharpness } = renderer.stats;
        const { x, z } = sim.ship.pos;
        box.textContent =
          `${Math.round(frames / seconds)} fps\n${drawCalls} draws, ${Math.round(triangles / 1000)}k tris\nsharpness ${sharpness.toFixed(2)}\n` +
          `${sim.world.bodies.len()} bodies\nseed ${sim.seed}\nship ${x.toFixed(0)}, ${z.toFixed(0)}`;
      }
      frames = 0;
      seconds = 0;
    },
  };
}
