import * as THREE from 'three';
import { DISGUISES } from '../config/disguises';
import type { Vec3 } from '../core/math';
import type { GameSim } from '../core/sim';
import type { Terrain } from '../world/terrain';
import { createDrape } from './drape';
import { at, drawn, instanced } from './geometry';
import { modelMaterial } from './modelMaterial';
import { blimp, propeller, PROPELLERS, cloud } from './models/disguises';

/** Seconds to change, and how long the burst of mist around it lasts. */
const CHANGE_SEC = 0.35;
const BURST_SEC = 0.7;
const BURST = 12;
/** How quickly the blimp turns its nose to where it is going. */
const TURN = 1.5;

/** White, with a little light of its own so it still looks like a cloud in the dark, and edges that dissolve into the air. */
function cloudMaterial(): THREE.MeshLambertMaterial {
  const material = new THREE.MeshLambertMaterial({ color: 0xf4f2fa, emissive: 0x8088b8, emissiveIntensity: 0.16, transparent: true });
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      'diffuseColor.a *= smoothstep(0.02, 0.6, abs(dot(normal, normalize(vViewPosition))));\n#include <opaque_fragment>',
    );
  };
  return material;
}

/** What the ship is hidden in, and a ring on the ground: a skeptic inside it sees through the disguise. */
export function createDisguiseView(scene: THREE.Object3D, terrain: Terrain) {
  const puffs = new THREE.Mesh(cloud(), cloudMaterial());
  puffs.castShadow = true;
  const airship = new THREE.Group();
  const props = instanced(propeller(), modelMaterial(), PROPELLERS.length);
  const envelope = new THREE.Mesh(blimp(), modelMaterial());
  envelope.castShadow = true;
  airship.add(envelope, props);
  const mist = instanced(
    new THREE.SphereGeometry(1, 14, 10),
    new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x9098c0, emissiveIntensity: 0.2, transparent: true, opacity: 0.6, depthWrite: false }),
    BURST,
  );
  mist.castShadow = mist.receiveShadow = false;
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.97, 1, 96).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0xa97bff, transparent: true, opacity: 0.7, depthWrite: false }),
  );
  scene.add(puffs, airship, mist, ring);
  let drapeRing: ((x: number, z: number) => void) | null = null;

  let shown = 0;
  let burst = BURST_SEC;
  let was = false;
  let yaw = 0;

  return {
    /** Returns how far the ship has changed: 0 = a saucer, 1 = something else. */
    update(sim: GameSim, { x, y, z }: Vec3, time: number, dt: number): number {
      const { id, on } = sim.disguise;
      if (!id) {
        puffs.visible = airship.visible = mist.visible = ring.visible = false;
        return 0;
      }
      if (!drapeRing) {
        const { seeThrough } = DISGUISES[id];
        ring.geometry.scale(seeThrough, 1, seeThrough);
        drapeRing = createDrape(ring, terrain, 0.28);
      }
      if (on !== was) burst = 0;
      was = on;
      burst = Math.min(BURST_SEC, burst + dt);
      shown = Math.min(1, Math.max(0, shown + ((on ? 1 : -1) * dt) / CHANGE_SEC));
      const size = shown * shown * (3 - 2 * shown);

      puffs.visible = id === 'cloud' && size > 0.01;
      if (puffs.visible) {
        // It swells and shrinks a little all the time.
        const swell = (phase: number): number => size * (1 + Math.sin(time * 0.9 + phase) * 0.03);
        puffs.position.set(x, y + Math.sin(time * 0.7) * 0.1, z);
        puffs.scale.set(swell(0), swell(2) * 0.9, swell(4));
      }

      const { vel } = sim.ship;
      if (Math.hypot(vel.x, vel.z) > 0.6) {
        const gap = Math.atan2(vel.x, vel.z) - yaw;
        yaw += Math.atan2(Math.sin(gap), Math.cos(gap)) * (1 - Math.exp(-TURN * dt));
      }
      airship.visible = id === 'blimp' && size > 0.01;
      if (airship.visible) {
        airship.position.set(x, y + 0.4 + Math.sin(time * 0.8) * 0.12, z);
        airship.rotation.y = yaw;
        airship.scale.setScalar(size);
        PROPELLERS.forEach((p, i) => props.setMatrixAt(i, at(p.x, p.y, p.z, 0, 0, time * 22 + i)));
        props.instanceMatrix.needsUpdate = true;
      }

      const age = burst / BURST_SEC;
      mist.count = age < 1 ? BURST : 0;
      for (let i = 0; i < mist.count; i++) {
        const a = (i / BURST) * Math.PI * 2 + (i % 3);
        const out = 1.5 + age * (2.4 + (i % 3) * 0.7);
        const grown = 1.5 * Math.sin(Math.PI * Math.min(1, age + 0.15));
        mist.setMatrixAt(i, at(x + Math.cos(a) * out, y + ((i % 4) - 1.2) * 0.6 * (1 + age), z + Math.sin(a) * out, 0, 0, 0, Math.max(0.01, grown)));
      }
      drawn(mist);

      ring.visible = on;
      if (on) drapeRing(x, z);
      return size;
    },
  };
}
