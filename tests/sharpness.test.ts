import { describe, expect, it } from 'vitest';
import { SHARPNESS } from '../src/config/view';
import { createSharpness } from '../src/render/sharpness';

/** Plays for a while on a device whose frames take `frameSec` at a pixel ratio. */
function play(sharpness: ReturnType<typeof createSharpness>, frameSec: (ratio: number) => number, seconds = 40): number {
  for (let t = 0; t < seconds; ) {
    const dt = frameSec(sharpness.ratio);
    sharpness.update(dt);
    t += dt;
  }
  return sharpness.ratio;
}

describe('sharpness', () => {
  it('stays at its best on a fast device', () => {
    expect(play(createSharpness(2), () => 1 / 60)).toBe(2);
  });
  it('goes down until the game is smooth', () => {
    const ratio = play(createSharpness(2), (r) => Math.max(1 / 60, 0.009 * r * r));
    expect(ratio).toBeLessThan(2);
    expect(0.009 * ratio * ratio).toBeLessThanOrEqual(SHARPNESS.slowFrameSec);
  });
  it('never goes below the lowest', () => {
    expect(play(createSharpness(2), (r) => 0.05 * r * r)).toBeCloseTo(SHARPNESS.lowest);
    expect(play(createSharpness(1), () => 0.05)).toBe(1);
  });
  it('stays sharp when lowering it does not help, as in a power saving mode', () => {
    expect(play(createSharpness(2), () => 1 / 30)).toBe(2);
  });
  it('ignores the slow start and pauses', () => {
    const s = createSharpness(2);
    for (let i = 0; i < 20; i++) s.update(0.1);
    for (let i = 0; i < 600; i++) s.update(i % 60 === 0 ? 2 : 1 / 60);
    expect(s.ratio).toBe(2);
  });
});
