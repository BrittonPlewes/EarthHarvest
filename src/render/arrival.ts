import * as THREE from 'three';
import { ARRIVAL, JOURNEY } from '../config/journey';
import { SHIP } from '../config/ship';
import { clamp01, lerp } from '../core/math';
import type { GameSim } from '../core/sim';
import { wayIn } from '../world/journey';

const smooth = (f: number): number => f * f * (3 - 2 * f);

/** A view that the game's own camera blends into. `share` is how much of it is left, from 1 to 0. */
export interface Swoop {
  eye: THREE.Vector3;
  look: THREE.Vector3;
  fov: number;
  portraitFov: number;
  share: number;
}

/**
 * The ship comes up the road from outside the map, seen from behind as in the race, while the camera
 * swings up to its usual place. Only for looks: the night itself starts when this is over.
 */
export function createArrival(sim: GameSim) {
  const { journey, road } = sim.layout;
  if (!journey || !road) return null;
  const spotAt = wayIn(road, journey.start);
  const { terrain } = sim;
  const swoop: Swoop = { eye: new THREE.Vector3(), look: new THREE.Vector3(), fov: ARRIVAL.camera.fov, portraitFov: ARRIVAL.camera.portraitFov, share: 1 };
  const pos = new THREE.Vector3();
  /** The ground is uneven, so an average keeps the flight and the camera calm. */
  const groundAt = (left: number): number => {
    let sum = 0;
    for (let i = -3; i <= 3; i++) {
      const p = spotAt(left + i * 4);
      sum += terrain.heightAt(p.x, p.z);
    }
    return sum / 7;
  };
  let left: number = ARRIVAL.distance;

  return {
    swoop,
    pos,
    /** Returns false once the ship is where the night starts. */
    update(dt: number): boolean {
      left = Math.max(0, left - JOURNEY.startSpeed * dt);
      const done = 1 - left / ARRIVAL.distance;
      const { camera, altitude, settle } = ARRIVAL;
      const here = spotAt(left);
      const ground = groundAt(left);
      const height = ground + lerp(altitude, SHIP.altitude, smooth(done));
      pos.set(here.x, lerp(height, sim.ship.pos.y, smooth(clamp01((done - settle) / (1 - settle)))), here.z);
      const behind = spotAt(left + camera.back);
      const ahead = spotAt(left - camera.lookAhead);
      swoop.eye.set(behind.x, Math.max(groundAt(left + camera.back), ground) + camera.up, behind.z);
      // Aims between the ship and the road ahead, so the ship stays in the picture in bends.
      swoop.look.set(lerp(here.x, ahead.x, 0.45), ground + camera.lookUp, ahead.z);
      swoop.share = 1 - smooth(clamp01((done - camera.hold) / (1 - camera.hold)));
      return left > 0;
    },
  };
}
