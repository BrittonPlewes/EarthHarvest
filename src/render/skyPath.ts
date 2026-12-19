import { SKY_AXIS, SKY_HEIGHTS, VIEW, type SkyBody } from '../config/view';
import { clamp01, lerp, type Vec3 } from '../core/math';

const smooth = (from: number, to: number, v: number): number => {
  const f = clamp01((v - from) / (to - from));
  return f * f * (3 - 2 * f);
};

/** How far a body has turned around the sky's axis. Before and after its path it carries on at the same pace. */
export function turnAt({ path }: SkyBody, progress: number): number {
  let i = 0;
  while (i < path.length - 2 && progress > path[i + 1]!.t) i++;
  const from = path[i]!;
  const to = path[i + 1]!;
  return lerp(from.turn, to.turn, (progress - from.t) / (to.t - from.t));
}

/** Direction from the ground toward the body, one unit long. Below the horizon, y is negative. */
export function directionAt(body: SkyBody, progress: number): Vec3 {
  const { latitude, declination } = SKY_AXIS;
  const turn = turnAt(body, progress);
  // Three directions: north (into the picture), west (to the left) and up.
  const view = VIEW.camera.yaw + Math.PI;
  const toPole = Math.sin(declination);
  const toTop = Math.cos(declination) * Math.cos(turn);
  const west = Math.cos(declination) * Math.sin(turn);
  const north = toPole * Math.cos(latitude) - toTop * Math.sin(latitude);
  return {
    x: north * Math.sin(view) + west * Math.cos(view),
    y: toPole * Math.sin(latitude) + toTop * Math.cos(latitude),
    z: north * Math.cos(view) - west * Math.sin(view),
  };
}

/** How strong its light and its glow in the haze are, and how far it is from its horizon colors (0) to its high ones (1). */
export function shineAt(body: SkyBody, height: number): { light: number; glow: number; high: number } {
  const high = smooth(0, SKY_HEIGHTS.high, height);
  return {
    light: body.intensity * smooth(SKY_HEIGHTS.light[0], SKY_HEIGHTS.light[1], height),
    glow: lerp(body.glowStrength[0], body.glowStrength[1], high) * smooth(SKY_HEIGHTS.afterglow, 0, height),
    high,
  };
}
