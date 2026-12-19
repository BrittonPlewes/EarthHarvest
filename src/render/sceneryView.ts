import * as THREE from 'three';
import type { SceneryKind } from '../config/props';
import { TERRAIN } from '../config/terrain';
import { lerp } from '../core/math';
import { createRng } from '../core/rng';
import { WRECKING } from '../config/structures';
import type { Structure } from '../entities/structure';
import type { LevelLayout, SceneryItem } from '../world/generateLevel';
import type { Road } from '../world/road';
import type { Terrain } from '../world/terrain';
import { at, instanced, merged, painted, toonMaterial } from './geometry';

const SAND = 0xd9a566;
const CACTUS = 0x4f9a5b;

const DARK = 0x2b2233;
const GLASS = 0x2a3554;
const CHROME = 0xcfd3dc;

const box = (w: number, h: number, d: number): THREE.BufferGeometry => new THREE.BoxGeometry(w, h, d);

/** A camper van, nose toward +z. */
function vanGeometry(body: number, top: number, extras: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const wheels = [-1.5, 1.5].flatMap((z) =>
    [-1.05, 1.05].map((x) => painted(new THREE.CylinderGeometry(0.45, 0.45, 0.3, 10), DARK, at(x, 0.45, z, 0, 0, Math.PI / 2))),
  );
  return merged([
    painted(box(2.3, 0.9, 4.8), body, at(0, 0.95, 0)),
    painted(box(2.2, 0.95, 4.5), top, at(0, 1.85, -0.1)),
    painted(box(2.26, 0.55, 2.9), GLASS, at(0, 1.85, -0.4)), // side windows
    painted(box(1.9, 0.6, 0.1), GLASS, at(0, 1.8, 2.16)), // windshield
    ...wheels,
    ...extras,
  ]);
}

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
  camperVan: () => vanGeometry(0x37a6a0, 0xf6ead2, [painted(box(1.5, 0.22, 1.9), 0xe8c14a, at(0, 2.42, -0.5))]), // roof box
  flowerVan: () => {
    const petals = [0, 1, 2, 3, 4, 5].map((i) => {
      const a = (i / 6) * Math.PI * 2;
      return painted(new THREE.CylinderGeometry(0.36, 0.36, 0.1, 8), i % 2 ? 0xfff3d6 : 0xff5fa2, at(Math.cos(a) * 0.6, 2.38, Math.sin(a) * 0.6 - 0.3));
    });
    const daisies = [-1.16, 1.16].flatMap((x) =>
      [-1.5, 0, 1.5].map((z) => painted(new THREE.CylinderGeometry(0.28, 0.28, 0.06, 6), 0xffe14d, at(x, 1, z, 0, 0, Math.PI / 2))),
    );
    const middle = painted(new THREE.CylinderGeometry(0.36, 0.36, 0.14, 8), 0xffe14d, at(0, 2.4, -0.3));
    return vanGeometry(0xf08a3c, 0xb7e3a1, [middle, ...petals, ...daisies]);
  },
  tepee: () => {
    // Stacked rings of one cone, each in its own color.
    const ring = (from: number, to: number, color: number): THREE.BufferGeometry =>
      painted(new THREE.CylinderGeometry(1.9 * (1 - to / 4), 1.9 * (1 - from / 4), to - from, 8), color, at(0, (from + to) / 2, 0));
    const poles = [0, 1, 2].map((i) =>
      painted(new THREE.CylinderGeometry(0.05, 0.05, 1.3, 4), 0x6b4226, at(0, 3.8, 0, 0.35, (i * Math.PI * 2) / 3)),
    );
    return merged([
      ring(0, 1, 0xf3e3c3),
      ring(1, 1.5, 0x9b6bff),
      ring(1.5, 2.2, 0xf3e3c3),
      ring(2.2, 2.7, 0xff5fa2),
      ring(2.7, 3.6, 0xf3e3c3),
      ...poles,
    ]);
  },
  truck: () => {
    const wheels = [-5.6, -4.4, 2.4, 3.4, 5.6].flatMap((z) =>
      [-1.1, 1.1].map((x) => painted(new THREE.CylinderGeometry(0.52, 0.52, 0.4, 10), DARK, at(x, 0.52, z, 0, 0, Math.PI / 2))),
    );
    const exhausts = [-1.1, 1.1].map((x) => painted(new THREE.CylinderGeometry(0.1, 0.1, 2.6, 6), CHROME, at(x, 2.6, 2.85)));
    return merged([
      painted(box(2.5, 2.7, 9), 0xe9e4da, at(0, 2.4, -2)), // trailer
      painted(box(2.54, 0.5, 9.04), 0xd8483e, at(0, 2, -2)), // stripe
      painted(box(1.5, 0.35, 12.4), DARK, at(0, 0.85, 0)), // frame
      painted(box(2.4, 2, 1.9), 0xd8483e, at(0, 2, 3.9)), // cab
      painted(box(2.1, 1, 1.6), 0xd8483e, at(0, 1.5, 5.6)), // hood
      painted(box(2.1, 0.7, 0.1), GLASS, at(0, 2.5, 4.87)),
      painted(box(2.46, 0.6, 0.9), GLASS, at(0, 2.5, 4.1)),
      painted(box(1.3, 0.7, 0.1), CHROME, at(0, 1.45, 6.42)), // grille
      ...exhausts,
      ...wheels,
    ]);
  },
  diner: () =>
    merged([
      painted(box(10, 2.9, 5.6), 0xe7e3ee, at(0, 1.45, 0)),
      painted(box(10.3, 0.5, 5.9), 0xe0485a, at(0, 3, 0)),
      painted(box(9.2, 0.25, 4.8), 0xb9b4c6, at(0, 3.3, 0)),
      painted(box(1.6, 0.6, 1.2), 0x8d8794, at(-2.5, 3.7, -0.8)), // fan
      painted(box(3.2, 1.1, 0.1), 0xffd98a, at(-2.9, 1.7, 2.8)), // lit windows
      painted(box(3.2, 1.1, 0.1), 0xffd98a, at(2.9, 1.7, 2.8)),
      painted(box(1.4, 2.2, 0.1), 0x3f7f86, at(0, 1.1, 2.81)), // door
      painted(box(9.6, 0.12, 1), 0x4ecdc4, at(0, 2.6, 3.2, 0.2)), // awning
    ]),
  fuelPump: () =>
    merged([
      painted(box(0.9, 1.5, 0.7), 0xe0485a, at(0, 0.85, 0)),
      painted(box(0.94, 0.4, 0.74), 0xf6ead2, at(0, 1.3, 0)),
      painted(box(1.6, 0.2, 1.4), 0xb9b4c6, at(0, 0.1, 0)),
    ]),
  donutSign: () => {
    const sprinkles = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => {
      const a = (i / 8) * Math.PI * 2;
      const color = [0xfff3d6, 0x4ecdc4, 0xffe14d][i % 3]!;
      return painted(box(0.12, 0.36, 0.12), color, at(Math.cos(a) * 1.2, 7.2 + Math.sin(a) * 1.2, 0.72, 0, 0, a * 2));
    });
    return merged([
      painted(new THREE.CylinderGeometry(0.16, 0.2, 6, 6), CHROME, at(0, 3, 0)),
      painted(new THREE.TorusGeometry(1.2, 0.6, 8, 16), 0xd69a55, at(0, 7.2, 0)),
      painted(new THREE.TorusGeometry(1.2, 0.56, 8, 16), 0xff7fb5, at(0, 7.2, 0.14)),
      ...sprinkles,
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

/** Pieces along each stretch of road. */
const ROAD_CUTS = 4;

/** The road: a ribbon of asphalt with painted lines, laid over the ground. */
function createRoadMesh({ points, halfWidth }: Road, terrain: Terrain): THREE.Mesh {
  const positions: number[] = [];
  const colors: number[] = [];
  const color = new THREE.Color();
  /** The spot `across` meters from the middle, at point `i`. Strips share these, so curves have no gaps. */
  const beside = (i: number, across: number): { x: number; z: number } => {
    const a = points[Math.max(0, i - 1)]!;
    const b = points[Math.min(points.length - 1, i + 1)]!;
    const length = Math.hypot(b.x - a.x, b.z - a.z);
    return { x: points[i]!.x + ((b.z - a.z) / length) * across, z: points[i]!.z - ((b.x - a.x) / length) * across };
  };
  /** Same, at a share `t` of the way to the next point. */
  const corner = (i: number, t: number, across: number, lift: number): [number, number, number] => {
    const p = beside(i, across);
    const q = beside(i + 1, across);
    const x = lerp(p.x, q.x, t);
    const z = lerp(p.z, q.z, t);
    return [x, terrain.heightAt(x, z) + lift, z];
  };
  // Cut into small pieces, so it hugs the ground and no bump pokes through.
  const strip = (i: number, from: number, to: number, shade: number, lift: number): void => {
    color.set(shade);
    for (let cut = 0; cut < ROAD_CUTS; cut++) {
      const t = cut / ROAD_CUTS;
      const next = (cut + 1) / ROAD_CUTS;
      const a = corner(i, t, from, lift);
      const b = corner(i, t, to, lift);
      const c = corner(i, next, from, lift);
      const d = corner(i, next, to, lift);
      positions.push(...a, ...c, ...b, ...b, ...c, ...d);
      for (let k = 0; k < 6; k++) colors.push(color.r, color.g, color.b);
    }
  };
  for (let i = 0; i < points.length - 1; i++) {
    for (let across = -halfWidth; across < halfWidth; across += 1) strip(i, across, across + 1, 0x5d5566, 0.14);
    for (const edge of [0.45 - halfWidth, halfWidth - 0.45]) strip(i, edge - 0.1, edge + 0.1, 0xe9e4da, 0.18);
    if (i % 2 === 0) strip(i, -0.14, 0.14, 0xffd14d, 0.18);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true }));
  mesh.receiveShadow = true;
  return mesh;
}

const lies = new THREE.Matrix4();
const GONE = new THREE.Vector3(0.0001, 0.0001, 0.0001);
/** How a wreck is made out of the original model. Kinds in `REMAINS` get a new model instead. */
function wreckPose(kind: SceneryKind): THREE.Matrix4 {
  if (kind === 'tent' || kind === 'tepee') return at(0, 0, 0, 0, 0.3, 0, 1.15, 0.16, 1.15); // flattened
  if (kind === 'donutSign') return at(0, 0.5, 0, Math.PI / 2 - 0.04); // toppled
  return at(0, -0.1, 0, 0, 0, 0.06, 1.06, 0.62, 0.98); // squashed
}

const CHARRED = 0x3a3138;
const REMAINS: Partial<Record<SceneryKind, () => THREE.BufferGeometry>> = {
  diner: () => {
    const rng = createRng(7);
    const slabs = Array.from({ length: 16 }, (_, i) => {
      const color = [0xe7e3ee, 0xe0485a, 0xb9b4c6, 0x8d8794, 0x4ecdc4][i % 5]!;
      const slab = box(rng.range(0.8, 2.6), 0.25, rng.range(0.7, 1.8));
      return painted(slab, color, at(rng.range(-4, 4), rng.range(0.3, 0.8), rng.range(-2, 2), rng.range(-0.5, 0.5), rng.range(0, 3), rng.range(-0.5, 0.5)));
    });
    return merged([
      painted(box(10, 0.3, 5.6), CHARRED, at(0, 0.15, 0)),
      painted(box(4.2, 1.9, 0.25), 0xe7e3ee, at(-2.9, 0.95, -2.65)), // what still stands of the walls
      painted(box(0.25, 1.4, 3), 0xe7e3ee, at(4.85, 0.7, -1.2)),
      painted(box(1.6, 0.9, 0.25), 0xe7e3ee, at(3.8, 0.45, -2.65)),
      painted(box(3.4, 0.9, 0.7), 0x3f7f86, at(-1.5, 0.6, -1.2, 0, 0.2, 0.12)), // the counter
      ...slabs,
    ]);
  },
  fuelPump: () =>
    merged([
      painted(new THREE.CylinderGeometry(2.4, 2.7, 0.08, 12), CHARRED, at(0, 0.05, 0)),
      painted(box(0.8, 0.35, 0.6), 0x6d2a33, at(0, 0.2, 0, 0.1, 0.4, 0.2)),
    ]),
};

/** Everything that never moves, unless it gets wrecked. */
export function createSceneryView(scene: THREE.Object3D, layout: LevelLayout, terrain: Terrain, seed: number, structures: readonly Structure[]) {
  scene.add(createGround(terrain, seed));
  if (layout.road) scene.add(createRoadMesh(layout.road, terrain));
  const material = toonMaterial();
  const place = (s: SceneryItem): THREE.Matrix4 => at(s.x, terrain.heightAt(s.x, s.z), s.z, 0, s.yaw, 0, s.scale);
  const meshes: Partial<Record<SceneryKind, { mesh: THREE.InstancedMesh; items: SceneryItem[] }>> = {};
  const remains: Partial<Record<SceneryKind, THREE.InstancedMesh>> = {};
  const shown = new Map<Structure, number>();
  const color = new THREE.Color();
  for (const s of structures) {
    if (remains[s.item.kind]) continue;
    const geometry = REMAINS[s.item.kind]?.();
    if (!geometry) continue;
    const mesh = instanced(geometry, material, structures.length);
    mesh.count = 0;
    remains[s.item.kind] = mesh;
    scene.add(mesh);
  }
  /** Changes the look of something that was damaged or wrecked. */
  const showDamage = (s: Structure): void => {
    const found = meshes[s.item.kind];
    if (!found) return;
    const { mesh, items } = found;
    const i = items.indexOf(s.item);
    const left = remains[s.item.kind];
    const battered = !s.wrecked && s.health < s.def.health * WRECKING.batteredShare;
    lies.copy(place(s.item));
    if (s.wrecked && left) {
      left.setMatrixAt(left.count++, lies);
      left.instanceMatrix.needsUpdate = true;
      lies.scale(GONE);
    } else if (s.wrecked) {
      lies.multiply(wreckPose(s.item.kind));
    } else if (battered) {
      lies.multiply(at(0, -0.05, 0, 0.02, 0, 0.04, 1, 0.94, 1));
    }
    mesh.setMatrixAt(i, lies);
    mesh.setColorAt(i, color.setScalar(s.wrecked ? 0.55 : battered ? 0.75 : 0.9));
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  };
  for (const kind of Object.keys(GEOMETRY) as SceneryKind[]) {
    const items = layout.scenery.filter((s) => s.kind === kind);
    const mesh = instanced(GEOMETRY[kind](), material, items.length);
    items.forEach((s, i) => mesh.setMatrixAt(i, place(s)));
    scene.add(mesh);
    meshes[kind] = { mesh, items };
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
      for (const s of structures) {
        const look = s.wrecked ? -1 : s.health;
        if ((shown.get(s) ?? s.def.health) === look) continue;
        shown.set(s, look);
        showDamage(s);
      }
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
