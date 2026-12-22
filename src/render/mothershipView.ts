import * as THREE from 'three';
import type { Terrain } from '../world/terrain';
import { hullSpot } from '../world/journey';
import { createDrape } from './drape';
import type { LevelConfig } from '../config/level';
import type { GameSim } from '../core/sim';
import { at, instanced, merged, painted } from './geometry';
import { modelMaterial, PAINT } from './modelMaterial';
import { DEPART } from '../config/view';

const CYAN = 0x6be3ff;
const LIGHTS = 18;

/** The mothership, parked behind its drop-off circle so it never hides the player. On board there is only the circle. */
export function createMothershipView(scene: THREE.Object3D, dock: LevelConfig['mothership'], terrain: Terrain, inside = false) {
  const ground = terrain.heightAt(dock.x, dock.z);
  const hull = new THREE.Group();
  const body = new THREE.Mesh(
    merged([
      painted(new THREE.SphereGeometry(13, 72, 16), 0x8d95b8, at(0, 0, 0, 0, 0, 0, 1, 0.2, 1), PAINT),
      painted(new THREE.CylinderGeometry(13.2, 13.2, 0.7, 72), 0x4b4370, at(0, 0, 0)),
      painted(new THREE.SphereGeometry(6, 40, 14, 0, Math.PI * 2, 0, Math.PI / 2), 0x6c5fc7, at(0, 1.8, 0, 0, 0, 0, 1, 0.6, 1)),
      painted(new THREE.CylinderGeometry(5, 3.5, 1.4, 40), 0x4b4370, at(0, -2.8, 0)),
    ]),
    modelMaterial(),
  );
  body.castShadow = true;
  const lights = instanced(new THREE.SphereGeometry(0.5, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff }), LIGHTS);
  lights.castShadow = false;
  hull.add(body, lights);
  const { x, z } = hullSpot(dock);

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(dock.dockRadius - 0.4, dock.dockRadius, 56).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: CYAN, transparent: true, depthWrite: false }),
  );
  createDrape(ring, terrain, 0.2)(dock.x, dock.z);
  const column = new THREE.Mesh(
    new THREE.CylinderGeometry(dock.dockRadius, dock.dockRadius, 16, 40, 1, true).translate(0, 8, 0),
    new THREE.MeshBasicMaterial({
      color: CYAN,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  column.position.set(dock.x, ground, dock.z);
  scene.add(hull, ring, column);

  const color = new THREE.Color();
  let leftAt = -1;
  return {
    /** `hidden` while the ship comes up the road: the view over the whole map would give it away. */
    update(sim: GameSim, time: number, hidden = false): void {
      if (sim.departed && leftAt < 0) leftAt = time;
      // Taking off: a moment's hum, then it shoots up and out of sight.
      const gone = leftAt < 0 ? 0 : Math.min(1, (time - leftAt) / DEPART.sec);
      hull.visible = !inside && !hidden && gone < 1;
      // The place of the tribute, until it turns out to be a trap.
      ring.visible = column.visible = !hidden && gone < 0.3 && (!sim.tribute || sim.tribute.phase === 'invited');
      const climb = gone < 0.25 ? 0 : ((gone - 0.25) / 0.75) ** 2.2 * DEPART.climb;
      const shake = gone > 0 && gone < 0.25 ? Math.sin(time * 60) * 0.15 : 0;
      hull.position.set(x + shake, ground + 17 + Math.sin(time * 0.7) * 0.4 + climb, z);
      hull.rotation.y = leftAt < 0 ? 0 : (time - leftAt) ** 2 * 0.6;
      for (let i = 0; i < LIGHTS; i++) {
        const a = (i / LIGHTS) * Math.PI * 2;
        lights.setMatrixAt(i, at(Math.cos(a) * 13.1, 0, Math.sin(a) * 13.1));
        lights.setColorAt(i, color.set((i + Math.floor(time * 6)) % 3 ? 0x4a6fa8 : 0xbdf4ff));
      }
      lights.instanceMatrix.needsUpdate = true;
      if (lights.instanceColor) lights.instanceColor.needsUpdate = true;
      const unloading = sim.docked && sim.cargo.length > 0;
      const pulse = 0.5 + Math.sin(time * (unloading ? 14 : 3)) * 0.5;
      const fade = 1 - Math.min(1, gone / 0.3);
      ring.material.opacity = (0.6 + pulse * 0.4) * fade;
      column.material.opacity = ((unloading ? 0.14 : 0.05) + pulse * 0.04) * fade;
    },
  };
}
