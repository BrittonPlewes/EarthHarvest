import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { VIEW } from '../src/config/view';
import { screenToWorld } from '../src/input/InputState';
import { bearingTo } from '../src/render/bearing';

const { yaw, pitch, fov } = VIEW.camera;
const SHIP = { x: 20, y: 13, z: -30 };

/** A camera above and behind the ship, as in the game. */
const camera = (aspect: number, distance: number): PerspectiveCamera => {
  const c = new PerspectiveCamera(fov, aspect, 1, 400);
  const focus = new Vector3(SHIP.x, 5, SHIP.z);
  c.position.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(distance).add(focus);
  c.lookAt(focus);
  c.updateMatrixWorld();
  return c;
};
const views = [camera(16 / 9, 50), camera(390 / 844, 86), camera(844 / 390, 65)];

describe('the arrow to the mothership', () => {
  it('points the way you have to steer, however far away it is', () => {
    for (const view of views) {
      for (const far of [60, 100, 180, 350]) {
        for (let a = 0; a < Math.PI * 2; a += Math.PI / 12) {
          const steer = { x: Math.cos(a), z: Math.sin(a) };
          const way = screenToWorld(steer, yaw);
          const { angle } = bearingTo(view, SHIP, { x: SHIP.x + way.x * far, y: 0, z: SHIP.z + way.z * far });
          const off = Math.atan2(Math.sin(angle - a), Math.cos(angle - a));
          // The slanted view squeezes angles a little, but never turns them around.
          expect(Math.abs(off)).toBeLessThan(0.35);
        }
      }
    }
  });

  it('shows up only when the target is out of view', () => {
    const behind = screenToWorld({ x: 0, z: 1 }, yaw);
    for (const view of views) {
      expect(bearingTo(view, SHIP, { x: SHIP.x + 3, y: 0, z: SHIP.z + 3 }).visible).toBe(true);
      for (const far of [80, 120, 200, 350]) {
        expect(bearingTo(view, SHIP, { x: SHIP.x + behind.x * far, y: 0, z: SHIP.z + behind.z * far }).visible).toBe(false);
      }
    }
  });
});
