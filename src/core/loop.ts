import { LOOP } from '../config/loop';

/**
 * Turns variable frame times into fixed simulation steps.
 * Returns how far we are between the last two steps (0..1), for interpolation.
 */
export function createFixedStepper(step: () => void): (frameSeconds: number) => number {
  let accumulator = 0;
  return (frameSeconds) => {
    accumulator += Math.min(frameSeconds, LOOP.maxFrameSec);
    while (accumulator >= LOOP.stepSec) {
      step();
      accumulator -= LOOP.stepSec;
    }
    return accumulator / LOOP.stepSec;
  };
}
