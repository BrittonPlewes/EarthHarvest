import * as THREE from 'three';
import { UNLOAD } from '../config/unload';
import type { GameSim } from '../core/sim';
import type { CargoItem } from '../systems/payload';
import { hullSpot } from '../world/journey';
import type { Terrain } from '../world/terrain';
import { instanced, merged } from './geometry';

type Kind = CargoItem['kind'];

/** Plain shapes that say what is going up: a little person, an animal, a box. */
const SHAPES: Record<Kind, () => THREE.BufferGeometry> = {
  person: () =>
    merged([
      new THREE.CapsuleGeometry(0.22, 0.6, 4, 10).translate(0, 0, 0),
      new THREE.SphereGeometry(0.2, 12, 8).translate(0, 0.6, 0),
      new THREE.CapsuleGeometry(0.07, 0.45, 2, 6).rotateZ(1.1).translate(-0.32, 0.2, 0),
      new THREE.CapsuleGeometry(0.07, 0.45, 2, 6).rotateZ(-1.1).translate(0.32, 0.2, 0),
    ]),
  animal: () =>
    merged([
      new THREE.SphereGeometry(0.5, 14, 10).scale(1.3, 0.75, 0.75),
      new THREE.SphereGeometry(0.26, 10, 8).translate(0.68, 0.18, 0),
      ...[-0.4, 0.4].flatMap((x) => [-0.2, 0.2].map((z) => new THREE.CylinderGeometry(0.08, 0.07, 0.45, 6).translate(x, -0.45, z))),
    ]),
  prop: () => new THREE.BoxGeometry(0.75, 0.75, 0.75),
};
const KINDS = Object.keys(SHAPES) as Kind[];

interface Rising {
  kind: Kind;
  age: number;
  from: THREE.Vector3;
  side: number;
  spin: number;
}

/** What the ship hands over at the mothership, rising one by one in a stream of light. */
export function createUnloadView(scene: THREE.Object3D, sim: GameSim, terrain: Terrain) {
  const dock = sim.level.mothership;
  const hull = hullSpot(dock);
  // On board they go down into the core instead.
  const belly = sim.containment ? new THREE.Vector3(dock.x, 0.2, dock.z) : new THREE.Vector3(hull.x, terrain.heightAt(dock.x, dock.z) + 17 - UNLOAD.belly, hull.z);

  const material = new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: UNLOAD.glow, emissiveIntensity: 0.7, transparent: true });
  const meshes = Object.fromEntries(
    KINDS.map((kind) => {
      const mesh = instanced(SHAPES[kind](), material, UNLOAD.max);
      mesh.castShadow = mesh.receiveShadow = false;
      mesh.frustumCulled = false;
      mesh.count = 0;
      scene.add(mesh);
      return [kind, mesh];
    }),
  ) as Record<Kind, THREE.InstancedMesh>;

  // The stream: an open tube, stretched from the ship to the mothership each frame.
  const stream = new THREE.Mesh(
    new THREE.CylinderGeometry(UNLOAD.stream.radius * 0.6, UNLOAD.stream.radius, 1, 24, 1, true).translate(0, 0.5, 0),
    new THREE.MeshBasicMaterial({ color: UNLOAD.stream.color, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
  );
  stream.frustumCulled = false;
  scene.add(stream);

  const rising: Rising[] = [];
  const spot = new THREE.Vector3();
  const matrix = new THREE.Matrix4();
  const turn = new THREE.Quaternion();
  const size = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const way = new THREE.Vector3();
  let shown = 0;
  let count = 0;

  return {
    /** One thing leaves the hold. */
    launch(kind: Kind, ship: THREE.Vector3): void {
      if (rising.length >= UNLOAD.max) rising.shift();
      rising.push({ kind, age: 0, from: ship.clone().setY(ship.y + 0.4), side: (count++ % 2 ? 1 : -1) * UNLOAD.sway, spin: 2 + (count % 3) });
    },
    update(sim: GameSim, ship: THREE.Vector3, dt: number, hidden: boolean): void {
      for (const r of rising) r.age += dt;
      while (rising[0] && rising[0].age >= UNLOAD.riseSec) rising.shift();

      const unloading = sim.docked && sim.cargo.length > 0;
      shown += ((unloading || rising.length > 0 ? 1 : 0) - shown) * Math.min(1, dt * 5);
      stream.visible = !hidden && shown > 0.01;
      if (stream.visible) {
        way.copy(belly).sub(ship);
        stream.position.copy(ship);
        stream.quaternion.setFromUnitVectors(up, way.clone().normalize());
        stream.scale.set(1, way.length(), 1);
        (stream.material as THREE.MeshBasicMaterial).opacity = shown * UNLOAD.stream.opacity * (0.85 + 0.15 * Math.sin(performance.now() / 60));
      }

      for (const kind of KINDS) meshes[kind].count = 0;
      if (hidden) return;
      for (const r of rising) {
        const s = r.age / UNLOAD.riseSec;
        const ease = s * s * (3 - 2 * s);
        spot.lerpVectors(r.from, belly, ease);
        // A gentle bow to one side, so they don't all go up one line.
        const bow = Math.sin(s * Math.PI) * r.side;
        spot.x += bow * 0.7;
        spot.z -= bow * 0.7;
        turn.setFromEuler(new THREE.Euler(s * 1.3, r.age * r.spin, Math.sin(r.age * 3) * 0.4));
        // Shrinks away into the mothership at the end.
        const scale = s < 0.75 ? 1 : 1 - (s - 0.75) / 0.25;
        size.setScalar(Math.max(0.01, scale) * UNLOAD.scale);
        const mesh = meshes[r.kind];
        mesh.setMatrixAt(mesh.count++, matrix.compose(spot, turn, size));
      }
      for (const kind of KINDS) meshes[kind].instanceMatrix.needsUpdate = true;
    },
  };
}
