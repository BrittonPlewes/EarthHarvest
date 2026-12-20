import { createPress, type InputSource } from './InputState';

const LEFT = ['ArrowLeft', 'KeyA'];
const RIGHT = ['ArrowRight', 'KeyD'];
const UP = ['ArrowUp', 'KeyW'];
const DOWN = ['ArrowDown', 'KeyS'];
const BEAM = ['Space'];
const DROP = ['KeyX'];
const DISGUISE = ['KeyC'];
const GAME_KEYS = new Set([...LEFT, ...RIGHT, ...UP, ...DOWN, ...BEAM, ...DROP, ...DISGUISE]);

export function createKeyboardInput(target: Window): InputSource {
  const held = new Set<string>();
  const drop = createPress();
  const disguise = createPress();
  target.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || !GAME_KEYS.has(e.code)) return;
    held.add(e.code);
    if (DROP.includes(e.code) && !e.repeat) drop.down();
    if (DISGUISE.includes(e.code) && !e.repeat) disguise.down();
    e.preventDefault(); // stop the page from scrolling
  });
  target.addEventListener('keyup', (e) => {
    held.delete(e.code);
    if (DROP.includes(e.code)) drop.up();
    if (DISGUISE.includes(e.code)) disguise.up();
  });
  // Keys released while another window has focus never send keyup.
  target.addEventListener('blur', () => {
    held.clear();
    drop.up();
    disguise.up();
  });

  const any = (codes: readonly string[]): number => (codes.some((c) => held.has(c)) ? 1 : 0);
  return {
    read: () => ({
      move: { x: any(RIGHT) - any(LEFT), z: any(DOWN) - any(UP) },
      beam: any(BEAM) === 1,
      drop: drop.read(),
      disguise: disguise.read(),
    }),
  };
}
