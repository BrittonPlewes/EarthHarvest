import { limitLength, type Vec2 } from '../core/math';

/** What the player wants to do. Screen-relative: x = right, z = down the screen. */
export interface InputState {
  move: Vec2;
  beam: boolean;
  /** Drop a crate from the hold. Once per press. */
  drop?: boolean;
  /** Put the disguise on, or take it off. Once per press. */
  disguise?: boolean;
}

/** Remembers a press until it has been read once, so a quick tap between two steps isn't missed. */
export function createPress(): { down: () => void; up: () => void; read: () => boolean } {
  let held = false;
  let tapped = false;
  return {
    down: () => void (held = tapped = true),
    up: () => void (held = false),
    read: () => {
      const on = held || tapped;
      tapped = false;
      return on;
    },
  };
}

export interface InputSource {
  read(): InputState;
}

/** Merges all devices, so keyboard, touch and (later) gamepad feed the same game logic. */
export function combineInputs(sources: readonly InputSource[]): InputState {
  const move = { x: 0, z: 0 };
  let beam = false;
  let drop = false;
  let disguise = false;
  for (const s of sources) {
    const i = s.read();
    move.x += i.move.x;
    move.z += i.move.z;
    beam ||= i.beam;
    drop ||= i.drop ?? false;
    disguise ||= i.disguise ?? false;
  }
  return { move: limitLength(move, 1), beam, drop, disguise };
}

/** Converts screen-relative movement into world directions for a camera turned by `yaw`. */
export function screenToWorld(move: Vec2, yaw: number): Vec2 {
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  return { x: move.x * c + move.z * s, z: -move.x * s + move.z * c };
}
