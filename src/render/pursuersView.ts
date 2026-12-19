import * as THREE from 'three';
import { DAMAGE } from '../config/damage';
import { getPursuer } from '../config/pursuers';
import { lerp, type Vec3 } from '../core/math';
import type { GameSim } from '../core/sim';
import { isActive } from '../systems/vehicles';
import { at, instanced, merged, painted, toonMaterial } from './geometry';
import { interpolate } from './interpolate';

const MAX_CARS = 16;
const PUFFS = 4;
/** Cars start smoking below this health. */
const SMOKE_HEALTH = 70;
const MAX_BULLETS = 40;
const RED = 0xff3b4e;
const BLUE = 0x3f7bff;

function patrolCarGeometry(): THREE.BufferGeometry {
  const box = (w: number, h: number, d: number): THREE.BufferGeometry => new THREE.BoxGeometry(w, h, d);
  const wheels = [-1.4, 1.4].flatMap((z) =>
    [-0.95, 0.95].map((x) =>
      painted(new THREE.CylinderGeometry(0.4, 0.4, 0.3, 10), 0x1d1826, at(x, -0.38, z, 0, 0, Math.PI / 2)),
    ),
  );
  return merged([
    painted(box(2.05, 0.6, 4.4), 0x23263d, at(0, -0.05, 0)),
    painted(box(2.1, 0.5, 1.6), 0xf4f4fa, at(0, -0.03, -0.1)), // white doors
    painted(box(1.75, 0.6, 2.1), 0xf4f4fa, at(0, 0.5, -0.25)),
    painted(box(1.79, 0.36, 1.6), 0x2a3554, at(0, 0.5, -0.25)), // side windows
    painted(box(1.5, 0.38, 2.14), 0x2a3554, at(0, 0.5, -0.25)), // front and rear glass
    painted(box(0.4, 0.16, 0.06), 0xfff3b8, at(0.65, 0, 2.21)),
    painted(box(0.4, 0.16, 0.06), 0xfff3b8, at(-0.65, 0, 2.21)),
    ...wheels,
  ]);
}

function pickupGeometry(): THREE.BufferGeometry {
  const box = (w: number, h: number, d: number): THREE.BufferGeometry => new THREE.BoxGeometry(w, h, d);
  const body = 0x6fc2b4;
  const wheels = [-1.65, 1.65].flatMap((z) =>
    [-0.95, 0.95].map((x) =>
      painted(new THREE.CylinderGeometry(0.48, 0.48, 0.34, 10), 0x1d1826, at(x, -0.34, z, 0, 0, Math.PI / 2)),
    ),
  );
  return merged([
    painted(box(2.05, 0.3, 5.2), body, at(0, -0.15, 0)),
    painted(box(1.95, 0.5, 1.5), body, at(0, 0.2, 1.8)), // hood
    painted(box(1.9, 1.1, 1.4), body, at(0, 0.5, 0.4)), // cab
    painted(box(1.94, 0.42, 1.1), 0x2a3554, at(0, 0.72, 0.4)),
    painted(box(1.6, 0.44, 1.44), 0x2a3554, at(0, 0.72, 0.4)),
    ...[-0.97, 0.97].map((x) => painted(box(0.12, 0.45, 2.3), body, at(x, 0.2, -1.45))), // sides of the bed
    painted(box(2.05, 0.45, 0.12), 0xe8dcc0, at(0, 0.2, -2.55)), // tailgate
    painted(box(1.8, 0.06, 2.2), 0x3a2f35, at(0, 0.03, -1.45)),
    painted(box(1.5, 0.14, 0.2), 0xffe9a8, at(0, 1.14, 0.75)), // roof lights
    painted(box(0.36, 0.2, 0.06), 0xfff3b8, at(0.7, 0.2, 2.56)),
    painted(box(0.36, 0.2, 0.06), 0xfff3b8, at(-0.7, 0.2, 2.56)),
    ...wheels,
  ]);
}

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
  const paint = toonMaterial();
  const bodies = {
    police: instanced(patrolCarGeometry(), paint, MAX_CARS),
    militia: instanced(pickupGeometry(), paint, MAX_CARS),
  };
  const beacons = instanced(new THREE.BoxGeometry(0.62, 0.24, 0.36), new THREE.MeshBasicMaterial(), MAX_CARS * 2);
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
    new THREE.IcosahedronGeometry(0.6, 0),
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

  return {
    update(sim: GameSim, ship: Vec3, alpha: number, time: number): void {
      const { pursuers, bullets: shots } = sim.pursuit;
      let puffs = 0;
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
