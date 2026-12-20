import { SHARPNESS } from '../config/view';

/**
 * Finds out how sharp the picture can be. If frames take too long it lowers the resolution step by step,
 * and takes a step back if that turns out not to help. Returns the new pixel ratio when it changes.
 */
export function createSharpness(best: number) {
  const lowest = Math.min(best, SHARPNESS.lowest);
  let ratio = best;
  let before: { ratio: number; frameSec: number } | null = null;
  let settled = false;
  let warmUp: number = SHARPNESS.warmUpSec;
  let seconds = 0;
  let frames = 0;
  return {
    get ratio(): number {
      return ratio;
    },
    /** Call once per frame while the game is being played. */
    update(frameSec: number): number | null {
      // Pauses, such as switching to another app, say nothing about speed.
      if (settled || frameSec > SHARPNESS.pauseSec) return null;
      if (warmUp > 0) {
        warmUp -= frameSec;
        return null;
      }
      seconds += frameSec;
      frames++;
      if (seconds < SHARPNESS.measureSec) return null;
      const average = seconds / frames;
      seconds = frames = 0;
      if (before && average > before.frameSec * SHARPNESS.worthIt) {
        ratio = before.ratio;
        settled = true;
        return ratio;
      }
      if (average <= SHARPNESS.slowFrameSec || ratio <= lowest) {
        before = null;
        return null;
      }
      before = { ratio, frameSec: average };
      ratio = Math.max(lowest, ratio * SHARPNESS.step);
      return ratio;
    },
  };
}
