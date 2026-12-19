export interface Vec2 {
  x: number;
  z: number;
}
export interface Vec3 {
  x: number;
  y: number;
  z: number;
}
export interface Quat {
  x: number;
  y: number;
  z: number;
  w: number;
}

export const clamp = (v: number, min: number, max: number): number => Math.min(max, Math.max(min, v));
export const clamp01 = (v: number): number => clamp(v, 0, 1);
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const dist2d = (a: Vec2, b: Vec2): number => Math.hypot(a.x - b.x, a.z - b.z);

/** Shortens a vector to `max` length if it is longer. */
export function limitLength(v: Vec2, max: number): Vec2 {
  const len = Math.hypot(v.x, v.z);
  return len > max ? { x: (v.x / len) * max, z: (v.z / len) * max } : { x: v.x, z: v.z };
}

/** Rotation about the vertical axis, where 0 faces +Z. */
export const yawQuat = (yaw: number): Quat => ({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) });

/** Turns a point about the vertical axis. Yaw 0 faces +z. */
export const rotateYaw = ({ x, z }: Vec2, yaw: number): Vec2 => ({
  x: x * Math.cos(yaw) + z * Math.sin(yaw),
  z: z * Math.cos(yaw) - x * Math.sin(yaw),
});
