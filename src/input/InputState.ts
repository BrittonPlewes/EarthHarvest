import { limitLength, type Vec2 } from '../core/math';

/** What the player wants to do. Screen-relative: x = right, z = down the screen. */
export interface InputState {
  move: Vec2;
  beam: boolean;
}

export interface InputSource {
  read(): InputState;
}

/** Merges all devices, so keyboard, touch and (later) gamepad feed the same game logic. */
export function combineInputs(sources: readonly InputSource[]): InputState {
  const move = { x: 0, z: 0 };
  let beam = false;
  for (const s of sources) {
    const i = s.read();
    move.x += i.move.x;
    move.z += i.move.z;
    beam ||= i.beam;
  }
  return { move: limitLength(move, 1), beam };
}

/** Converts screen-relative movement into world directions for a camera turned by `yaw`. */
export function screenToWorld(move: Vec2, yaw: number): Vec2 {
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  return { x: move.x * c + move.z * s, z: -move.x * s + move.z * c };
}
