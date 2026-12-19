import { MESA } from '../config/terrain';
import { lerp, type Vec3 } from '../core/math';
import type { Mesa } from './terrain';

/** Corners of a mesa at a share `t` of its height: 0 = ground, 1 = top. Below 0 is its buried foot. */
export function mesaRing(m: Mesa, t: number): Vec3[] {
  const r = m.radius * lerp(1, MESA.taper, t);
  return Array.from({ length: MESA.sides }, (_, i) => {
    const a = m.yaw + (i / MESA.sides) * Math.PI * 2;
    return { x: m.x + Math.sin(a) * r, y: m.base + m.height * t, z: m.z + Math.cos(a) * r };
  });
}

/** Top and bottom corners. Physics and rendering both use these, so the rock is exactly as wide as it looks. */
export const mesaOutline = (m: Mesa): Vec3[] => [...mesaRing(m, -MESA.sunk / m.height), ...mesaRing(m, 1)];
