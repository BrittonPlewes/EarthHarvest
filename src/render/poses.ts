export type PoseId = 'idle' | 'dance' | 'wave' | 'aim' | 'walk' | 'run' | 'panic' | 'dazed' | 'sick' | 'film' | 'shout' | 'bow';

/**
 * Angles in radians. Negative swings an arm or leg forward. Elbows bend forward (negative),
 * knees backward (positive). Index 0 is the person's left (+x), 1 is the right.
 */
export interface Pose {
  shoulder: [number, number];
  /** How far the arms are held away from the body. */
  spread: [number, number];
  elbow: [number, number];
  hip: [number, number];
  knee: [number, number];
  lean: number;
  nod: number;
  /** How far the body is lifted, and turned about its own axis. */
  rise: number;
  twist: number;
}

export const createPose = (): Pose => ({ shoulder: [0, 0], spread: [0, 0], elbow: [0, 0], hip: [0, 0], knee: [0, 0], lean: 0, nod: 0, rise: 0, twist: 0 });

const { sin, cos, abs, max } = Math;

/** Fills in a pose. `phase` keeps counting up and gives everybody their own rhythm. */
export function strike(pose: Pose, id: PoseId, phase: number): void {
  pose.lean = pose.nod = pose.rise = pose.twist = 0;
  for (const i of [0, 1] as const) {
    const side = i === 0 ? 1 : -1;
    let [shoulder, spread, elbow, hip, knee] = [sin(phase * 0.2) * 0.04, 0.14, -0.15, 0, 0.03];
    if (id === 'walk') {
      shoulder = sin(phase) * 0.6 * side;
      elbow = -0.4;
      hip = -sin(phase) * 0.6 * side;
      knee = 0.1 + max(0, cos(phase) * side) * 0.9;
    } else if (id === 'run') {
      // Arms in the air: nobody runs calmly from a flying saucer.
      shoulder = -2.7 + sin(phase * 1.6) * 0.35 * side;
      spread = 0.35;
      elbow = -0.35 - abs(sin(phase * 1.6 + side)) * 0.6;
      hip = -sin(phase * 1.6) * 1.0 * side;
      knee = 0.2 + max(0, cos(phase * 1.6) * side) * 1.6;
    } else if (id === 'dance') {
      shoulder = -2.2 + sin(phase * 0.5) * 0.7 * side;
      spread = 0.5;
      elbow = -0.5 - sin(phase * 0.5 + side) * 0.4;
      hip = sin(phase * 0.5) * 0.3 * side - 0.1;
      knee = 0.25 + max(0, sin(phase * 0.5) * -side) * 0.5;
    } else if (id === 'wave' && i === 0) {
      shoulder = -2.8;
      spread = 0.45 + sin(phase) * 0.3;
      elbow = -0.3;
    } else if (id === 'aim') {
      // Both hands on the gun, pointing up at the ship.
      shoulder = -2.1;
      spread = i === 0 ? -0.32 : -0.12;
      elbow = i === 0 ? -0.25 : -0.05;
      hip = -0.25 * side;
      knee = 0.15;
    } else if (id === 'panic') {
      shoulder = -2.6 + sin(phase * 2.2 + side) * 0.8;
      spread = 0.5;
      elbow = -0.5;
      hip = sin(phase * 1.8) * 0.9 * side;
      knee = 0.5 + cos(phase * 1.8) * 0.5 * side;
    } else if (id === 'sick') {
      // Bent over, holding their belly.
      shoulder = -0.7;
      spread = -0.2;
      elbow = -1.5;
      hip = -0.15 * side;
      knee = 0.35;
    } else if (id === 'film') {
      // The camera at the right eye, the other hand steadying it.
      shoulder = i === 0 ? -1.5 : -1.75;
      spread = i === 0 ? -0.5 : -0.25;
      elbow = i === 0 ? -1.1 : -0.5;
    } else if (id === 'shout') {
      // The megaphone at the mouth in the right hand, the left fist pumping now and then.
      const pump = max(0, sin(phase * 0.35));
      shoulder = i === 0 ? -1.2 - pump * 1.6 : -1.75;
      spread = i === 0 ? 0.25 : -0.25;
      elbow = i === 0 ? -1.2 + pump * 0.8 : -0.5;
    } else if (id === 'bow') {
      // Arms up toward the honored one, then all the way down.
      const down = 0.5 - 0.5 * cos(phase * 0.28);
      shoulder = -2.9 + down * 1.5;
      spread = 0.25;
      elbow = -0.1;
      hip = -down * 0.9;
      knee = down * 0.5;
    } else if (id === 'dazed') {
      shoulder = -0.5 * side;
      spread = 1.1;
      hip = -0.2 * side;
      knee = 0.3;
    }
    pose.shoulder[i] = shoulder;
    pose.spread[i] = spread * side;
    pose.elbow[i] = elbow;
    pose.hip[i] = hip;
    pose.knee[i] = knee;
  }
  if (id === 'walk') pose.rise = abs(cos(phase)) * 0.05 - 0.04;
  if (id === 'run') {
    pose.rise = abs(cos(phase * 1.6)) * 0.12 - 0.06;
    pose.lean = 0.22;
  }
  if (id === 'dance') {
    pose.rise = abs(sin(phase * 0.5)) * 0.1 - 0.03;
    pose.twist = sin(phase * 0.25) * 0.8;
    pose.nod = sin(phase * 0.5) * 0.2;
  }
  if (id === 'bow') {
    const down = 0.5 - 0.5 * cos(phase * 0.28);
    pose.lean = down * 0.95;
    pose.rise = -down * 0.05;
    pose.nod = -0.25 + down * 0.4;
  }
  if (id === 'sick') {
    pose.lean = 0.65 + max(0, sin(phase * 0.6)) * 0.3;
    pose.nod = 0.3;
  }
  if (id === 'aim') pose.nod = -0.5;
  if (id === 'film') pose.nod = -0.25;
  if (id === 'shout') {
    pose.nod = -0.1 + sin(phase * 0.7) * 0.06;
    pose.lean = -0.05;
  }
}
