import * as THREE from 'three';
import { DAMAGE } from '../config/damage';
import { getPursuer } from '../config/pursuers';
import { lerp, yawQuat, type Vec3 } from '../core/math';
import type { GameSim } from '../core/sim';
import { gunnersOf, isActive } from '../systems/vehicles';
import { at, drawn, instanced } from './geometry';
import { interpolate } from './interpolate';
import { lightBeams } from './lightBeams';
import { modelMaterial } from './modelMaterial';
import type { Figure } from './peopleView';
import { roundBox } from './models/shapes';
import { fbiCar, patrolCar, pickup, sedan } from './models/vehicles';

const MAX_CARS = 40;
const PUFFS = 4;
/** Cars start smoking below this health. */
const SMOKE_HEALTH = 70;
const MAX_BULLETS = 60;
const RED = 0xff3b4e;
const BLUE = 0x3f7bff;

/** The model of each kind, and where its red and blue lights are: to both sides of the middle, above it, and ahead of it. */
const LOOKS: Record<string, { model: () => THREE.BufferGeometry; beacons?: { x: number; y: number; z: number }; tints?: readonly number[] }> = {
  patrolCar: { model: patrolCar, beacons: { x: 0.36, y: 0.93, z: -0.25 } },
  fbiCar: { model: fbiCar, beacons: { x: 0.3, y: -0.06, z: 2.42 } },
  pickup: { model: pickup },
  farmTruck: { model: () => pickup(0xc4553c) },
  sedan: { model: () => sedan(), tints: [0xd8483c, 0x4a7fd0, 0xf4f4f4, 0x3f9a6a, 0x9a9aa6, 0x2f3440, 0xe0a040, 0x8f4ab0] },
  taxi: { model: () => sedan(true) },
};

/** Pickups, and police cars with flashing lights and searchlights, plus the bullets they fire. */
export function createPursuersView(scene: THREE.Object3D) {
  const paint = modelMaterial();
  const bodies = new Map(Object.entries(LOOKS).map(([def, { model }]) => [def, instanced(model(), paint, MAX_CARS)]));
  const beacons = instanced(roundBox(0.6, 0.2, 0.3, 0.07), new THREE.MeshBasicMaterial(), MAX_CARS * 2);
  const searchlights = lightBeams(0xffe9b0, 0.3, MAX_CARS);
  const bullets = instanced(
    new THREE.SphereGeometry(0.2, 6, 5).scale(1, 1, 4),
    new THREE.MeshBasicMaterial(),
    MAX_BULLETS,
  );
  const flat = [beacons, searchlights, bullets];
  for (const m of flat) m.castShadow = m.receiveShadow = false;
  const smoke = instanced(
    new THREE.IcosahedronGeometry(0.6, 2),
    new THREE.MeshLambertMaterial({ color: 0x3a3544, transparent: true, opacity: 0.55, depthWrite: false }),
    MAX_CARS * PUFFS,
  );
  flat.push(smoke);
  smoke.castShadow = false;
  const all = [...bodies.values(), ...flat];
  scene.add(...all);

  const pos = new THREE.Vector3();
  const rot = new THREE.Quaternion();
  const one = new THREE.Vector3(1, 1, 1);
  const car = new THREE.Matrix4();
  const m = new THREE.Matrix4();
  const aim = new THREE.Vector3();
  const size = new THREE.Vector3();
  const color = new THREE.Color();
  const normal = new THREE.Vector3();
  const tilt = new THREE.Quaternion();
  const forward = new THREE.Vector3(0, 0, 1);
  const riders: Figure[] = [];
  const facing = new THREE.Quaternion();

  return {
    /** The gunners in the backs of trucks, as of the last update. */
    riders: riders as readonly Figure[],
    update(sim: GameSim, ship: Vec3, alpha: number, time: number): void {
      const { pursuers, bullets: shots } = sim.pursuit;
      let puffs = 0;
      riders.length = 0;
      const n = Math.min(pursuers.length, MAX_CARS);
      beacons.count = 0;
      for (const cars of bodies.values()) cars.count = 0;
      for (let i = 0; i < n; i++) {
        const p = pursuers[i]!;
        const { half } = getPursuer(p.def);
        const cars = bodies.get(p.def)!;
        const lights = LOOKS[p.def]!.beacons;
        const slot = cars.count++;
        interpolate(p, alpha, pos, rot);
        const { terrain } = sim;
        const e = half.length;
        normal.set(
          terrain.heightAt(pos.x - e, pos.z) - terrain.heightAt(pos.x + e, pos.z),
          e * 2,
          terrain.heightAt(pos.x, pos.z - e) - terrain.heightAt(pos.x, pos.z + e),
        );
        tilt.setFromUnitVectors(THREE.Object3D.DEFAULT_UP, normal.normalize());
        if (!p.loose) rot.premultiply(tilt); // otherwise physics already tilts it
        const wrecked = p.mode === 'wrecked';
        car.compose(pos, rot, one);
        for (const { rider, spot } of gunnersOf(p)) {
          const at = new THREE.Vector3(spot.x, spot.y, spot.z).applyMatrix4(car);
          // Guns up while hunting, arms up while dangling. They lean along with the truck.
          const hunting = p.mode === 'chasing' && !p.loose;
          const yaw = hunting ? Math.atan2(ship.x - at.x, ship.z - at.z) - p.yaw : 0;
          const q = yawQuat(yaw);
          riders.push({
            id: rider.id,
            archetype: getPursuer(p.def).crew.archetype,
            shirt: rider.shirt,
            pose: hunting ? 'aim' : p.air === 'grounded' ? 'idle' : 'panic',
            worried: false,
            pos: at,
            rot: rot.clone().multiply(facing.set(q.x, q.y, q.z, q.w)),
          });
        }
        // A wreck is squashed and scorched.
        cars.setMatrixAt(slot, wrecked ? m.copy(car).multiply(at(0, -0.12, 0, 0, 0, 0.05, 1.06, 0.72, 0.96)) : car);
        const health = p.health / DAMAGE.vehicleHealth;
        const tints = LOOKS[p.def]!.tints;
        cars.setColorAt(slot, color.set(tints?.[p.id % tints.length] ?? 0xffffff).multiplyScalar(wrecked ? 0.5 : 0.55 + 0.45 * health));
        if (p.health < SMOKE_HEALTH) {
          for (let k = 0; k < (wrecked ? PUFFS : 2); k++) {
            const age = (time * 0.5 + k / PUFFS + i * 0.37) % 1;
            const sway = Math.sin(time + k * 2 + i) * 0.4 * age;
            smoke.setMatrixAt(puffs++, at(pos.x + sway, pos.y + 0.6 + age * 4, pos.z + sway, 0, k, 0, 0.4 + age * 1.1));
          }
        }
        const redOn = Math.floor(time * 7 + p.id * 0.5) % 2 === 0;
        const flashing = isActive(p);
        if (lights) for (const side of [0, 1]) {
          const on = flashing && redOn === (side === 0);
          beacons.setMatrixAt(beacons.count, m.makeTranslation(side ? lights.x : -lights.x, lights.y, lights.z).premultiply(car));
          beacons.setColorAt(beacons.count++, color.set(side ? BLUE : RED).multiplyScalar(on ? 1.6 : 0.25));
        }
        // The searchlight points at the ship, or sweeps the sky while searching.
        pos.y += half.height;
        if (p.mode === 'chasing') aim.set(ship.x, ship.y, ship.z).sub(pos);
        else {
          const a = p.yaw + Math.sin(time * 0.9 + p.id * 2) * 1.2;
          aim.set(Math.sin(a) * 13, 8, Math.cos(a) * 13);
        }
        // It carries on past the ship, so that it only fades out behind it.
        const length = aim.length() * 1.5;
        rot.setFromUnitVectors(forward, aim.normalize());
        searchlights.setMatrixAt(i, m.compose(pos, rot, size.set(length * 0.12, length * 0.12, flashing ? length : 0.001)));
      }
      searchlights.count = n;
      smoke.count = puffs;

      const b = Math.min(shots.length, MAX_BULLETS);
      for (let i = 0; i < b; i++) {
        const s = shots[i]!;
        pos.set(lerp(s.prevPos.x, s.pos.x, alpha), lerp(s.prevPos.y, s.pos.y, alpha), lerp(s.prevPos.z, s.pos.z, alpha));
        rot.setFromUnitVectors(forward, aim.set(s.vel.x, s.vel.y, s.vel.z).normalize());
        bullets.setMatrixAt(i, m.compose(pos, rot, s.ray ? size.set(1.3, 1.3, 1.9) : one));
        bullets.setColorAt(i, color.set(s.ray ? 0xff5fd0 : 0xfff08a));
      }
      bullets.count = b;
      for (const mesh of all) {
        drawn(mesh);
      }
    },
  };
}
