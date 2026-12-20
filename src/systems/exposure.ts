import type { LightDef } from '../config/lights';
import { dist2d, type Vec2 } from '../core/math';

/** A lamp or fire somewhere on the map. */
export interface LightSource {
  pos: Vec2;
  def: LightDef;
  /** False once it is wrecked. */
  isOn: () => boolean;
}

/** How strongly a light shines on something this far away: full right next to it, fading softly to nothing. */
export function lightFrom({ reach, exposes }: LightDef, distance: number): number {
  const near = Math.max(0, 1 - (distance / reach) ** 2);
  return exposes * near * near;
}

/**
 * How well lit a spot is, from 0 (pitch dark) to 1 (broad daylight). Each light takes away a share
 * of the darkness that is left, so several add up without ever passing 1.
 */
export function exposureAt(at: Vec2, sky: number, lights: readonly LightSource[]): number {
  let dark = 1 - sky;
  for (const l of lights) if (l.isOn()) dark *= 1 - lightFrom(l.def, dist2d(l.pos, at));
  return 1 - dark;
}
