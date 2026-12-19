import { describe, expect, it } from 'vitest';
import { SKY_BODIES, VIEW } from '../src/config/view';
import { directionAt, shineAt } from '../src/render/skyPath';

const [sun, moon] = [SKY_BODIES[0]!, SKY_BODIES[1]!];
const height = (body: typeof sun, t: number): number => Math.asin(directionAt(body, t).y);
/** Where it is seen from the camera: how far ahead, and how far to the right. */
const seen = (body: typeof sun, t: number): { ahead: number; right: number } => {
  const { x, z } = directionAt(body, t);
  const { yaw } = VIEW.camera;
  return { ahead: -x * Math.sin(yaw) - z * Math.cos(yaw), right: x * Math.cos(yaw) - z * Math.sin(yaw) };
};
const steps = Array.from({ length: 201 }, (_, i) => i / 200);

describe('the sky', () => {
  it('has a sun that sinks below the horizon and comes up again', () => {
    expect(height(sun, 0)).toBeGreaterThan(0.3);
    for (const t of steps.filter((s) => s < 0.14)) expect(height(sun, t + 0.005)).toBeLessThan(height(sun, t));
    for (const t of steps.filter((s) => s > 0.16 && s < 0.84)) expect(height(sun, t)).toBeLessThan(0);
    expect(height(sun, 1)).toBeGreaterThan(0.3);
  });

  it('has a moon that crosses the sky in between', () => {
    expect(height(moon, 0.15)).toBeLessThan(0);
    expect(height(moon, 0.5)).toBeGreaterThan(1);
    expect(height(moon, 0.85)).toBeLessThan(0);
  });

  it('sets ahead on the left and rises ahead on the right', () => {
    for (const [body, t, side] of [[sun, 0.14, -1], [sun, 0.86, 1], [moon, 0.18, 1], [moon, 0.82, -1]] as const) {
      expect(Math.abs(height(body, t))).toBeLessThan(0.02);
      expect(seen(body, t).ahead).toBeGreaterThan(0.5);
      expect(seen(body, t).right * side).toBeGreaterThan(0.5);
    }
  });

  it('never has two lights at once, and no sudden changes in light', () => {
    let last = [sun, moon].map((b) => shineAt(b, height(b, 0)).light);
    for (const t of steps) {
      const now = [sun, moon].map((b) => shineAt(b, height(b, t)).light);
      expect(Math.min(...now)).toBe(0);
      now.forEach((l, i) => expect(Math.abs(l - last[i]!)).toBeLessThan(0.6));
      last = now;
      expect(Math.hypot(...Object.values(directionAt(sun, t)))).toBeCloseTo(1);
    }
  });
});
