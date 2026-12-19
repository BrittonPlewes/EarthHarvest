import * as THREE from 'three';
import { DAMAGE } from '../config/damage';
import { getPursuer } from '../config/pursuers';
import { lerp, yawQuat, type Vec3 } from '../core/math';
import type { GameSim } from '../core/sim';
import { gunnersOf, isActive } from '../systems/vehicles';
import { at, instanced } from './geometry';
import { interpolate } from './interpolate';
import { modelMaterial } from './modelMaterial';
import type { Figure } from './peopleView';
import { roundBox } from './models/shapes';
import { patrolCar, pickup } from './models/vehicles';

const MAX_CARS = 16;
const PUFFS = 4;
/** Cars start smoking below this health. */
const SMOKE_HEALTH = 70;
const MAX_BULLETS = 40;
const RED = 0xff3b4e;
const BLUE = 0x3f7bff;

const glow = (opacity: number, color = 0xffffff): THREE.MeshBasicMaterial =>
  new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

/** Pickups, and police cars with flashing lights and searchlights, plus the bullets they fire. */
export function createPursuersView(scene: THREE.Object3D) {
  const paint = modelMaterial();
  const bodies = {
    police: instanced(patrolCar(), paint, MAX_CARS),
    militia: instanced(pickup(), paint, MAX_CARS),
  };
  const beacons = instanced(roundBox(0.6, 0.2, 0.3, 0.07), new THREE.MeshBasicMaterial(), MAX_CARS * 2);
  const pools = instanced(new THREE.CircleGeometry(4.2, 24).rotateX(-Math.PI / 2), glow(0.16), MAX_CARS);
  // A cone one unit long with its tip at the origin, opening toward +Z.
  const searchlights = instanced(
    new THREE.CylinderGeometry(0.12, 1, 1, 18, 1, true).translate(0, -0.5, 0).rotateX(-Math.PI / 2),
    glow(0.06, 0xffe9b0),
    MAX_CARS,
  );
  const bullets = instanced(
    new THREE.SphereGeometry(0.2, 6, 5).scale(1, 1, 4),
    new THREE.MeshBasicMaterial({ color: 0xfff08a }),
    MAX_BULLETS,
  );
  const flat = [beacons, pools, searchlights, bullets];
  for (const m of flat) m.castShadow = m.receiveShadow = false;
  const smoke = instanced(
    new THREE.IcosahedronGeometry(0.6, 2),
    new THREE.MeshLambertMaterial({ color: 0x3a3544, transparent: true, opacity: 0.55, depthWrite: false }),
    MAX_CARS * PUFFS,
  );
  flat.push(smoke);
  smoke.castShadow = false;
  const all = [...Object.values(bodies), ...flat];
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
      bodies.police.count = bodies.militia.count = beacons.count = 0;
      for (let i = 0; i < n; i++) {
        const p = pursuers[i]!;
        const { half, force } = getPursuer(p.def);
        const cars = bodies[force];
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
        cars.setColorAt(slot, color.setScalar(wrecked ? 0.5 : 0.55 + 0.45 * health));
        if (p.health < SMOKE_HEALTH) {
          for (let k = 0; k < (wrecked ? PUFFS : 2); k++) {
            const age = (time * 0.5 + k / PUFFS + i * 0.37) % 1;
            const sway = Math.sin(time + k * 2 + i) * 0.4 * age;
            smoke.setMatrixAt(puffs++, at(pos.x + sway, pos.y + 0.6 + age * 4, pos.z + sway, 0, k, 0, 0.4 + age * 1.1));
          }
        }
        const redOn = Math.floor(time * 7 + p.id * 0.5) % 2 === 0;
        const flashing = isActive(p);
        if (force === 'police') for (const side of [0, 1]) {
          const on = flashing && redOn === (side === 0);
          beacons.setMatrixAt(beacons.count, m.makeTranslation(side ? 0.36 : -0.36, half.height + 0.18, -0.25).premultiply(car));
          beacons.setColorAt(beacons.count++, color.set(side ? BLUE : RED).multiplyScalar(on ? 1.6 : 0.25));
        }
        // Slopes tilt both the car and its pool of light.
        pools.setMatrixAt(i, m.compose(aim.set(pos.x, pos.y - half.height + 0.3, pos.z), tilt, one));
        pools.setColorAt(i, color.set(redOn ? RED : BLUE).multiplyScalar(flashing && force === 'police' && p.air === 'grounded' ? 1 : 0));

        // The searchlight points at the ship, or sweeps the sky while searching.
        pos.y += half.height;
        if (p.mode === 'chasing') aim.set(ship.x, ship.y, ship.z).sub(pos);
        else {
          const a = p.yaw + Math.sin(time * 0.9 + p.id * 2) * 1.2;
          aim.set(Math.sin(a) * 13, 8, Math.cos(a) * 13);
        }
        const length = aim.length();
        rot.setFromUnitVectors(forward, aim.divideScalar(length));
        searchlights.setMatrixAt(i, m.compose(pos, rot, size.set(length * 0.11, length * 0.11, flashing ? length : 0.001)));
      }
      pools.count = searchlights.count = n;
      smoke.count = puffs;

      const b = Math.min(shots.length, MAX_BULLETS);
      for (let i = 0; i < b; i++) {
        const s = shots[i]!;
        pos.set(lerp(s.prevPos.x, s.pos.x, alpha), lerp(s.prevPos.y, s.pos.y, alpha), lerp(s.prevPos.z, s.pos.z, alpha));
        rot.setFromUnitVectors(forward, aim.set(s.vel.x, s.vel.y, s.vel.z).normalize());
        bullets.setMatrixAt(i, m.compose(pos, rot, one));
      }
      bullets.count = b;
      for (const mesh of all) {
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      }
    },
  };
}
