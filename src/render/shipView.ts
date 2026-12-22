import * as THREE from 'three';
import { SHIP } from '../config/ship';
import { dist2d, type Vec3 } from '../core/math';
import { isReachable } from '../entities/liftable';
import type { GameSim } from '../core/sim';
import type { Terrain } from '../world/terrain';
import { createDrape } from './drape';
import { at, instanced, merged, painted } from './geometry';
import { modelMaterial, PAINT } from './modelMaterial';

const GREEN = 0x7dff9a;
const RIM_LIGHTS = 10;
const RINGS = 4;
const ARC_SEGMENTS = 48;

const glowMaterial = (color: number, opacity: number): THREE.MeshBasicMaterial =>
  new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

/** The saucer itself, with its pilot and the lights around its rim. */
export function createSaucer() {
  const ship = new THREE.Group();
  const hullMaterial = modelMaterial();
  const hull = new THREE.Mesh(
    merged([
      painted(new THREE.SphereGeometry(2.7, 48, 16), 0xb9c4dc, at(0, 0, 0, 0, 0, 0, 1, 0.26, 1), PAINT),
      painted(new THREE.CylinderGeometry(2.78, 2.78, 0.2, 48), 0x6c5fc7, at(0, 0, 0)),
      painted(new THREE.CylinderGeometry(1.2, 0.8, 0.4, 28), 0x4b4370, at(0, -0.75, 0)),
      painted(new THREE.CylinderGeometry(1.35, 1.5, 0.25, 32), 0x6c5fc7, at(0, 0.62, 0)),
      // The pilot
      painted(new THREE.SphereGeometry(0.5, 20, 14), 0x86e06c, at(0, 1.25, 0, 0, 0, 0, 1, 1.05, 0.9)),
      painted(new THREE.SphereGeometry(0.17, 8, 6), 0x1a1530, at(0.06, 1.32, 0.42, 0, 0, 0.4, 1, 1.4, 0.6)),
      painted(new THREE.SphereGeometry(0.17, 8, 6), 0x1a1530, at(0.42, 1.32, 0.06, 0, 0, -0.4, 0.6, 1.4, 1)),
    ]),
    hullMaterial,
  );
  hull.castShadow = true;
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(1.3, 32, 14, 0, Math.PI * 2, 0, Math.PI / 2),
    new THREE.MeshLambertMaterial({ color: 0x9be8ff, transparent: true, opacity: 0.35, depthWrite: false }),
  );
  dome.position.y = 0.7;
  const lights = instanced(new THREE.SphereGeometry(0.2, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff }), RIM_LIGHTS);
  lights.castShadow = false;
  ship.add(hull, dome, lights);
  const color = new THREE.Color();
  return {
    ship,
    /** Lights it up red, from 0 to 1. */
    flash: (amount: number): void => void hullMaterial.emissive.setRGB(amount, amount * 0.15, amount * 0.1),
    update(time: number): void {
      for (let i = 0; i < RIM_LIGHTS; i++) {
        const a = (i / RIM_LIGHTS) * Math.PI * 2 + time * 0.8;
        lights.setMatrixAt(i, at(Math.cos(a) * 2.75, 0, Math.sin(a) * 2.75));
        lights.setColorAt(i, color.set((i + Math.floor(time * 4)) % 2 ? 0xffe46b : 0xff6fa5));
      }
      lights.instanceMatrix.needsUpdate = true;
      if (lights.instanceColor) lights.instanceColor.needsUpdate = true;
    },
  };
}

/** The saucer, its beam, the aiming circle on the ground and the stability ring. */
export function createShipView(scene: THREE.Object3D, terrain: Terrain, radius: number) {
  const saucer = createSaucer();
  const { ship } = saucer;

  const cone = new THREE.Mesh(
    new THREE.CylinderGeometry(0.9, radius, 1, 28, 1, true),
    glowMaterial(GREEN, 0.3),
  );
  const rings = instanced(new THREE.TorusGeometry(1, 0.035, 4, 32).rotateX(Math.PI / 2), glowMaterial(0xd6ffe0, 0.6), RINGS);
  rings.castShadow = false;
  const spot = new THREE.SpotLight(GREEN, 0, SHIP.altitude * 2, 0.3, 0.4);
  spot.target.position.set(0, 0, 0);

  const reticle = new THREE.Mesh(
    new THREE.RingGeometry(radius - 0.14, radius, 48).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: GREEN, transparent: true, depthWrite: false }),
  );
  // Flat disc under the ship: without it, judging where the ship hovers is hard.
  const blob = new THREE.Mesh(
    new THREE.CircleGeometry(2.2, 28).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0x0a0618, transparent: true, opacity: 0.28, depthWrite: false }),
  );
  // High enough to clear the road, which lies a little above the ground itself.
  const drapeReticle = createDrape(reticle, terrain, 0.3);
  const drapeBlob = createDrape(blob, terrain, 0.26);
  const arc = new THREE.Mesh(
    new THREE.RingGeometry(1.15, 1.5, ARC_SEGMENTS).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ transparent: true, depthTest: false, side: THREE.DoubleSide }),
  );
  arc.renderOrder = 5;
  scene.add(ship, cone, rings, spot, spot.target, reticle, blob, arc);

  const SMOKE = 10;
  const smoke = instanced(
    new THREE.IcosahedronGeometry(0.6, 2),
    new THREE.MeshLambertMaterial({ color: 0x4a4458, transparent: true, opacity: 0.55, depthWrite: false }),
    SMOKE,
  );
  smoke.castShadow = false;
  scene.add(smoke);
  let flash = 0;
  let flashHull = 0;

  return {
    /** `disguise` runs from 0 (a saucer) to 1 (hidden inside something else). */
    update(sim: GameSim, at3: Vec3, time: number, dt: number, disguise: number): void {
      const { x, z } = at3;
      const { beam, ship: s } = sim;
      const y = at3.y + (sim.shotDown ? 0 : Math.sin(time * 2.2) * 0.15);
      ship.position.set(x, y, z);
      ship.visible = disguise < 0.98;
      ship.scale.setScalar(Math.max(0.01, 1 - disguise));
      // Lean into the direction of travel.
      const ease = 1 - Math.exp(-8 * dt);
      ship.rotation.x += (s.vel.z * 0.018 - ship.rotation.x) * ease;
      ship.rotation.z += (-s.vel.x * 0.018 - ship.rotation.z) * ease;
      if (sim.shotDown) {
        ship.rotation.y += dt * 5;
        ship.rotation.z = 0.45;
      }
      const hurt = s.hull < flashHull;
      flashHull = s.hull;
      flash = hurt ? 1 : Math.max(0, flash - dt * 5);
      saucer.flash(flash);
      // Smoke gets thicker as the hull gets weaker.
      const smoking = Math.round((1 - s.hull / s.stats.hull) * SMOKE);
      smoke.count = smoking < 2 || disguise > 0.5 ? 0 : smoking;
      for (let i = 0; i < smoke.count; i++) {
        const age = (time * 0.7 + i / SMOKE) % 1;
        const size = 0.35 + age * 0.9;
        smoke.setMatrixAt(
          i,
          at(x + Math.sin(i * 7.3) * 1.3 - s.vel.x * age * 0.35, y + 0.5 + age * 3.5, z + Math.cos(i * 4.1) * 1.3 - s.vel.z * age * 0.35, 0, i, 0, size),
        );
      }
      smoke.instanceMatrix.needsUpdate = true;
      saucer.update(time);

      const ground = terrain.skinAt(x, z);
      // Out in space there is no ground to aim at.
      reticle.visible = blob.visible = sim.tribute?.phase !== 'free';
      cone.visible = rings.visible = beam.on;
      spot.intensity = beam.on ? 700 : 0;
      spot.position.set(x, y - 0.8, z);
      spot.target.position.set(x, ground, z);
      if (beam.on) {
        const height = Math.max(0.5, y - 0.8 - ground);
        cone.position.set(x, ground + height / 2, z);
        cone.scale.y = height;
        for (let i = 0; i < RINGS; i++) {
          const up = (time * 0.6 + i / RINGS) % 1;
          rings.setMatrixAt(i, at(x, ground + up * height, z, 0, 0, 0, radius + (0.9 - radius) * up, 1, radius + (0.9 - radius) * up));
        }
        rings.instanceMatrix.needsUpdate = true;
      }

      const inReach = sim.liftables.some((i) => isReachable(i) && dist2d(i.pos, s.pos) <= radius);
      drapeReticle(x, z);
      reticle.material.opacity = beam.on || inReach ? 0.95 : 0.35;
      drapeBlob(x, z);

      const t = beam.target;
      arc.visible = t !== null;
      if (t) {
        arc.position.set(t.pos.x, t.pos.y, t.pos.z);
        arc.geometry.setDrawRange(0, Math.ceil(beam.stability * ARC_SEGMENTS) * 6);
        arc.material.color.set(beam.stability > 0.5 ? GREEN : 0xff5a5a);
      }
    },
  };
}
