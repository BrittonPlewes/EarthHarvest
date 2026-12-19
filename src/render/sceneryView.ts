import * as THREE from 'three';
import type { SceneryKind } from '../config/props';
import { TERRAIN } from '../config/terrain';
import { createRng } from '../core/rng';
import type { LevelLayout } from '../world/generateLevel';
import type { Terrain } from '../world/terrain';
import { at, instanced, merged, painted, toonMaterial } from './geometry';

const SAND = 0xd9a566;
const CACTUS = 0x4f9a5b;

const GEOMETRY: Record<SceneryKind, () => THREE.BufferGeometry> = {
  cactus: () =>
    merged([
      painted(new THREE.CapsuleGeometry(0.4, 2.1, 2, 7), CACTUS, at(0, 1.35, 0)),
      painted(new THREE.CapsuleGeometry(0.22, 0.7, 2, 6), CACTUS, at(0.95, 1.9, 0)),
      painted(new THREE.CapsuleGeometry(0.2, 0.5, 2, 6), CACTUS, at(0.55, 1.45, 0, 0, 0, Math.PI / 2)),
      painted(new THREE.CapsuleGeometry(0.2, 0.5, 2, 6), CACTUS, at(-0.85, 1.5, 0)),
      painted(new THREE.CapsuleGeometry(0.18, 0.4, 2, 6), CACTUS, at(-0.5, 1.15, 0, 0, 0, Math.PI / 2)),
      painted(new THREE.IcosahedronGeometry(0.17, 0), 0xff6fa5, at(0, 2.85, 0)),
    ]),
  rock: () =>
    merged([
      painted(new THREE.IcosahedronGeometry(1, 0), 0xa8735a, at(0, 0.35, 0, 0.3, 0.4, 0, 1, 0.8, 0.9)),
      painted(new THREE.IcosahedronGeometry(0.5, 0), 0xbd8566, at(0.8, 0.15, 0.4, 0, 1, 0.5)),
    ]),
  tent: () =>
    merged([
      painted(new THREE.CylinderGeometry(0.06, 2.5, 2.2, 4), 0xf0643c, at(0, 1.1, 0, 0, Math.PI / 4)),
      painted(new THREE.CircleGeometry(0.75, 3), 0x3a2440, at(0, 0.55, -1.42, 0.67, Math.PI, Math.PI / 2)),
    ]),
  camperVan: () => {
    const box = (w: number, h: number, d: number): THREE.BufferGeometry => new THREE.BoxGeometry(w, h, d);
    const wheels = [-1.5, 1.5].flatMap((z) =>
      [-1.05, 1.05].map((x) =>
        painted(new THREE.CylinderGeometry(0.45, 0.45, 0.3, 10), 0x2b2233, at(x, 0.45, z, 0, 0, Math.PI / 2)),
      ),
    );
    return merged([
      painted(box(2.3, 0.9, 4.8), 0x37a6a0, at(0, 0.95, 0)),
      painted(box(2.2, 0.95, 4.5), 0xf6ead2, at(0, 1.85, -0.1)),
      painted(box(2.26, 0.55, 2.9), 0x2a3554, at(0, 1.85, -0.4)), // side windows
      painted(box(1.9, 0.6, 0.1), 0x2a3554, at(0, 1.8, 2.16)), // windshield
      painted(box(1.5, 0.22, 1.9), 0xe8c14a, at(0, 2.42, -0.5)), // roof box
      ...wheels,
    ]);
  },
  campfire: () => {
    const logs = [0, 1, 2].map((i) =>
      painted(new THREE.CylinderGeometry(0.13, 0.13, 1.3, 5), 0x6b4226, at(0, 0.15, 0, Math.PI / 2, 0, (i * Math.PI) / 3)),
    );
    const stones = [0, 1, 2, 3, 4, 5, 6].map((i) => {
      const a = (i / 7) * Math.PI * 2;
      return painted(new THREE.IcosahedronGeometry(0.2, 0), 0x8d8794, at(Math.cos(a) * 0.85, 0.1, Math.sin(a) * 0.85));
    });
    return merged([...logs, ...stones]);
  },
};

/** The hills, drawn from the same grid of heights that physics uses. */
function createGround(terrain: Terrain, seed: number): THREE.Mesh {
  const { tiles, extent, heights } = terrain.grid;
  const size = (extent * 2) / tiles;
  const rng = createRng(seed);
  const positions = new Float32Array(tiles * tiles * 18);
  const colors = new Float32Array(positions.length);
  const c = new THREE.Color();
  let at = 0;
  const corner = (row: number, col: number): void => {
    positions[at] = col * size - extent;
    positions[at + 1] = heights[row * (tiles + 1) + col]!;
    positions[at + 2] = row * size - extent;
    c.toArray(colors, at);
    at += 3;
  };
  // One shade per triangle gives a faceted, low-poly look. Higher ground is paler.
  const shade = (row: number, col: number): void => {
    const height = heights[row * (tiles + 1) + col]! / (TERRAIN.hills.height + TERRAIN.bumps.height);
    c.set(SAND).offsetHSL(rng.range(-0.008, 0.008), 0, rng.range(-0.02, 0.02) + (height - 0.5) * 0.26);
  };
  for (let row = 0; row < tiles; row++) {
    for (let col = 0; col < tiles; col++) {
      shade(row, col);
      corner(row, col);
      corner(row + 1, col);
      corner(row, col + 1);
      shade(row + 1, col + 1);
      corner(row + 1, col + 1);
      corner(row, col + 1);
      corner(row + 1, col);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true }));
  mesh.receiveShadow = true;
  return mesh;
}

/** Everything that never moves, apart from the flicker of the campfires. */
export function createSceneryView(scene: THREE.Object3D, layout: LevelLayout, terrain: Terrain, seed: number) {
  scene.add(createGround(terrain, seed));
  const material = toonMaterial();
  for (const kind of Object.keys(GEOMETRY) as SceneryKind[]) {
    const items = layout.scenery.filter((s) => s.kind === kind);
    const mesh = instanced(GEOMETRY[kind](), material, items.length);
    items.forEach((s, i) => mesh.setMatrixAt(i, at(s.x, terrain.heightAt(s.x, s.z), s.z, 0, s.yaw, 0, s.scale)));
    scene.add(mesh);
  }

  const fires = layout.scenery
    .filter((s) => s.kind === 'campfire')
    .map((f) => ({ ...f, y: terrain.heightAt(f.x, f.z) }));
  const flames = instanced(
    new THREE.ConeGeometry(0.42, 1.2, 6).translate(0, 0.75, 0),
    new THREE.MeshBasicMaterial({ color: 0xffa52e }),
    fires.length,
  );
  flames.castShadow = false;
  const glow = instanced(
    new THREE.CircleGeometry(1, 24).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({
      color: 0xff7a1f,
      transparent: true,
      opacity: 0.09,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
    fires.length * 3,
  );
  glow.castShadow = false;
  scene.add(flames, glow);

  return {
    update(time: number): void {
      fires.forEach((f, i) => {
        const flicker = 1 + Math.sin(time * 11 + i * 2) * 0.12 + Math.sin(time * 17 + i) * 0.08;
        flames.setMatrixAt(i, at(f.x, f.y, f.z, 0, time * 2, 0, 1, flicker, 1));
        // Three stacked discs fake a soft pool of light, far cheaper than real lights.
        [2.2, 3.8, 5.6].forEach((r, ring) =>
          glow.setMatrixAt(i * 3 + ring, at(f.x, f.y + 0.05 + ring * 0.03, f.z, 0, 0, 0, r * (0.94 + flicker * 0.06))),
        );
      });
      flames.instanceMatrix.needsUpdate = true;
      glow.instanceMatrix.needsUpdate = true;
    },
  };
}
