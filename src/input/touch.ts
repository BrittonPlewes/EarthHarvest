import { limitLength } from '../core/math';
import { createPress, type InputSource } from './InputState';

const STICK_RANGE_PX = 52;
const DEAD_ZONE = 0.12;

/** Floating joypad (appears under the right thumb) and beam, drop and disguise buttons for the left thumb. */
export function createTouchInput(root: HTMLElement): InputSource {
  root.innerHTML = `
    <div class="stick-zone"><div class="stick"><div class="knob"></div></div></div>
    <button class="beam-button" type="button" tabindex="-1" aria-label="Tractor beam (hold)">BEAM</button>
    <button class="drop-button" type="button" tabindex="-1" aria-label="Drop a crate">DROP</button>
    <button class="disguise-button" type="button" tabindex="-1" aria-label="Disguise">HIDE</button>`;
  const zone = root.querySelector<HTMLElement>('.stick-zone')!;
  const stick = root.querySelector<HTMLElement>('.stick')!;
  const knob = root.querySelector<HTMLElement>('.knob')!;
  const button = root.querySelector<HTMLElement>('.beam-button')!;

  const dropButton = root.querySelector<HTMLElement>('.drop-button')!;
  const disguiseButton = root.querySelector<HTMLElement>('.disguise-button')!;

  const drop = createPress();
  const disguise = createPress();
  let move = { x: 0, z: 0 };
  let beam = false;
  let stickPointer: number | null = null;
  let origin = { x: 0, y: 0 };

  const showTouchUi = (e: PointerEvent): void => {
    if (e.pointerType === 'touch') document.body.classList.add('touch');
  };
  window.addEventListener('pointerdown', showTouchUi, { capture: true });
  if (window.matchMedia('(pointer: coarse)').matches) document.body.classList.add('touch');

  const setDrop = (on: boolean): void => {
    if (on) drop.down();
    else drop.up();
    dropButton.classList.toggle('active', on);
  };
  const setDisguise = (on: boolean): void => {
    if (on) disguise.down();
    else disguise.up();
    disguiseButton.classList.toggle('active', on);
  };
  const setBeam = (on: boolean): void => {
    beam = on;
    button.classList.toggle('active', on);
  };

  zone.addEventListener('pointerdown', (e) => {
    if (stickPointer !== null) return;
    stickPointer = e.pointerId;
    zone.setPointerCapture(e.pointerId);
    origin = { x: e.clientX, y: e.clientY };
    const box = zone.getBoundingClientRect();
    stick.style.left = `${e.clientX - box.left}px`;
    stick.style.top = `${e.clientY - box.top}px`;
    stick.classList.add('active');
  });
  zone.addEventListener('pointermove', (e) => {
    if (e.pointerId !== stickPointer) return;
    const v = limitLength(
      { x: (e.clientX - origin.x) / STICK_RANGE_PX, z: (e.clientY - origin.y) / STICK_RANGE_PX },
      1,
    );
    knob.style.transform = `translate(${v.x * STICK_RANGE_PX}px, ${v.z * STICK_RANGE_PX}px)`;
    move = Math.hypot(v.x, v.z) < DEAD_ZONE ? { x: 0, z: 0 } : v;
  });
  const releaseStick = (e: PointerEvent): void => {
    if (e.pointerId !== stickPointer) return;
    stickPointer = null;
    move = { x: 0, z: 0 };
    knob.style.transform = '';
    stick.classList.remove('active');
  };
  button.addEventListener('pointerdown', (e) => {
    button.setPointerCapture(e.pointerId);
    setBeam(true);
  });
  dropButton.addEventListener('pointerdown', (e) => {
    dropButton.setPointerCapture(e.pointerId);
    setDrop(true);
  });
  disguiseButton.addEventListener('pointerdown', (e) => {
    disguiseButton.setPointerCapture(e.pointerId);
    setDisguise(true);
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
    zone.addEventListener(type, releaseStick);
    button.addEventListener(type, () => setBeam(false));
    dropButton.addEventListener(type, () => setDrop(false));
    disguiseButton.addEventListener(type, () => setDisguise(false));
  }
  root.addEventListener('contextmenu', (e) => e.preventDefault());

  return { read: () => ({ move, beam, drop: drop.read(), disguise: disguise.read() }) };
}
