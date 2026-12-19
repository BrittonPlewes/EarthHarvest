import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { MESA } from '../config/terrain';
import { VIEW } from '../config/view';
import { clamp, clamp01, lerp, type Vec3 } from '../core/math';
import { createRng } from '../core/rng';
import { around, mesaRadiusAt } from '../world/mesaShape';
import { lineHitsMesa, type Mesa, type Terrain } from '../world/terrain';
import { at, instanced } from './geometry';
import { fractal, noise } from './noise';
import { rockMaterial, withValue } from './surfaces';
import { hardness } from './textures';

const FADED = 0.28;
const FADE_SPEED = 8;
/** How far toward the camera to look for rock in the way. */
const REACH = 60;
const TURN = Math.PI * 2;

/** How finely rock is cut up: sides per meter of radius, and the height of a row. The edge of the map gets less. */
const DETAIL = { mesa: { sides: 5, row: 0.6 }, rim: { sides: 2.6, row: 1.4 } } as const;
/** How deep the weather has eaten into the cliffs, in meters, at most this share of the radius. */
const WEAR = { layers: 0.75, gullies: 1.1, share: 0.13, screeRows: 5 } as const;

/** How far the cliff is worn back at a spot. Never outward, so there is no more rock than you can bump into. */
function wear(m: Mesa, x: number, y: number, z: number, isSpire: boolean): number {
  const reach = Math.min(1, (m.radius * WEAR.share) / (WEAR.layers + WEAR.gullies) / 0.6);
  // Layers wobble a little, like they do in the texture.
  const soft = 1 - hardness(y + (noise(x / 9, z / 9, 3) - 0.5) * 1.6);
  // Tall, narrow folds: they change quickly along the wall and slowly up it.
  const fold = Math.abs(noise(x / 2.6, z / 2.6, y / 11) - 0.5) * 2;
  const chips = noise(x * 1.1, z * 1.1, y * 1.1);
  const layers = soft * WEAR.layers * (isSpire ? 1.5 : 1);
  return (layers + (1 - fold) ** 2 * WEAR.gullies + chips * 0.3) * reach;
}

/** A weathered rock formation, inside the shape that physics uses. */
function mesaGeometry(m: Mesa, isRim: boolean): THREE.BufferGeometry {
  const { shape } = m;
  const detail = isRim ? DETAIL.rim : DETAIL.mesa;
  const sides = Math.round(clamp(m.radius * detail.sides, 36, 96));
  const isSpire = m.height > m.radius * MESA.spire;
  const cliffRows = Math.ceil(m.height / detail.row);
  const positions: number[] = [];
  const colors: number[] = [];
  const scree: number[] = [];
  const rows = WEAR.screeRows + cliffRows + 2;
  const rim: Vec3[] = [];
  for (let row = 0; row < rows; row++) {
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * TURN;
      const sin = Math.sin(a);
      const cos = Math.cos(a);
      const foot = around(shape.foot, a);
      const slopeTop = around(shape.scree, a);
      const up = row - 1 - WEAR.screeRows;
      // One buried row, then the rubble, then the cliff.
      const y = row === 0 ? foot - MESA.sunk : up < 0 ? lerp(foot, slopeTop, (row - 1) / WEAR.screeRows) : lerp(slopeTop, m.top, up / cliffRows);
      let r = mesaRadiusAt(m, a, y);
      const x = m.x + sin * r;
      const z = m.z + cos * r;
      let dark = 0;
      if (up >= 0) {
        const fromTop = m.top - y;
        const bite = wear(m, x, y, z, isSpire) * clamp01(up / 3) * clamp01(0.25 + fromTop / 2.5);
        // Spires carry a wide stone on a narrow neck.
        const neck = isSpire ? m.radius * 0.14 * Math.exp(-(((fromTop - 3) / 1.3) ** 2)) : 0;
        r -= bite + neck + (up === cliffRows ? 0.25 : 0);
        dark = clamp01(bite / 1.1) * 0.35 + (neck > 0.2 ? 0.1 : 0);
      } else {
        r -= noise(x / 1.5, z / 1.5, y) * 0.3 * clamp01(row - 1);
      }
      const point = { x: m.x + sin * r, y, z: m.z + cos * r };
      positions.push(point.x, point.y, point.z);
      const shade = 1 - dark;
      colors.push(shade, shade, shade);
      scree.push(up >= 0 ? (up === 0 ? 0.12 : 0) : row === 0 ? 1 : 1 - (0.75 * (row - 1)) / WEAR.screeRows);
      if (row === rows - 1) rim.push(point);
    }
  }
  const indices: number[] = [];
  for (let row = 0; row < rows - 1; row++) {
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides;
      const at = row * sides;
      indices.push(at + i, at + j, at + sides + j, at + i, at + sides + j, at + sides + i);
    }
  }
  // The flat top has corners of its own, which keeps the edge crisp.
  const start = positions.length / 3;
  const rings = 4;
  for (let ring = 0; ring <= rings; ring++) {
    for (const p of rim) {
      const t = 1 - ring / rings;
      const x = lerp(m.x, p.x, t);
      const z = lerp(m.z, p.z, t);
      positions.push(x, m.top - (ring === 0 ? 0 : noise(x / 4, z / 4) * 0.15), z);
      colors.push(1, 1, 1);
      scree.push(0);
    }
  }
  for (let ring = 0; ring < rings; ring++) {
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides;
      const at = start + ring * sides;
      indices.push(at + i, at + j, at + sides + j, at + i, at + sides + j, at + sides + i);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setAttribute('aScree', new THREE.Float32BufferAttribute(scree, 1));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** A rounded, lumpy stone of about 1 m across each way. */
export function boulder(seed: number, place: THREE.Matrix4, detail = 3): THREE.BufferGeometry {
  const smooth = new THREE.IcosahedronGeometry(1, detail);
  smooth.deleteAttribute('uv');
  smooth.deleteAttribute('normal');
  const g = mergeVertices(smooth);
  smooth.dispose();
  const position = g.getAttribute('position');
  const p = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) {
    p.fromBufferAttribute(position, i);
    // Broad, flat-ish faces with rounded corners.
    const lump = fractal(p.x * 1.3 + 9, p.y * 1.3 + 9, 3, p.z * 1.3 + seed * 13);
    p.multiplyScalar(0.6 + Math.min(lump, 0.54) * 0.85);
    position.setXYZ(i, p.x, p.y, p.z);
  }
  g.applyMatrix4(place);
  g.computeVertexNormals();
  const colors = new Float32Array(position.count * 3).fill(0.95);
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return withValue(g, 'aScree', 0);
}

/** Fallen stones lying on and around the slopes of rubble. Just for looks, so they are small. */
function createFallenStones(terrain: Terrain): THREE.InstancedMesh {
  const rng = createRng(5);
  const places: THREE.Matrix4[] = [];
  for (const m of terrain.mesas) {
    for (let i = 0; i < m.radius * 1.6; i++) {
      const a = rng.range(0, TURN);
      const reach = m.radius * around(m.shape.outline, a) * rng.range(0.84, 1.12);
      const x = m.x + Math.sin(a) * reach;
      const z = m.z + Math.cos(a) * reach;
      const size = rng.range(0.16, 0.5);
      places.push(at(x, terrain.skinAt(x, z) + size * 0.15, z, rng.range(0, 6), rng.range(0, 6), 0, size, size * 0.8, size * 1.1));
    }
  }
  const mesh = instanced(boulder(3, new THREE.Matrix4(), 1), rockMaterial(), places.length);
  mesh.castShadow = false; // too small to notice
  places.forEach((p, i) => mesh.setMatrixAt(i, p));
  return mesh;
}

/** Mesas and cliffs. Any that stand between the camera and the ship turn see-through. */
export function createMesasView(scene: THREE.Object3D, terrain: Terrain) {
  const rocks = [...terrain.mesas, ...terrain.rim].map((mesa, i) => {
    const material = rockMaterial();
    const mesh = new THREE.Mesh(mesaGeometry(mesa, i >= terrain.mesas.length), material);
    mesh.castShadow = mesh.receiveShadow = true;
    scene.add(mesh);
    return { mesa, material };
  });
  if (terrain.mesas.length > 0) scene.add(createFallenStones(terrain));
  const { yaw, pitch } = VIEW.camera;
  const toCamera = {
    x: Math.sin(yaw) * Math.cos(pitch) * REACH,
    y: Math.sin(pitch) * REACH,
    z: Math.cos(yaw) * Math.cos(pitch) * REACH,
  };
  const inFront = (mesa: Mesa, p: Vec3): boolean =>
    lineHitsMesa(mesa, p, { x: p.x + toCamera.x, y: p.y + toCamera.y, z: p.z + toCamera.z }, 3);

  return {
    update(ship: Vec3, dt: number): void {
      const below = { x: ship.x, y: terrain.surfaceAt(ship.x, ship.z) + 0.5, z: ship.z };
      for (const { mesa, material } of rocks) {
        const target = inFront(mesa, ship) || inFront(mesa, below) ? FADED : 1;
        material.opacity += (target - material.opacity) * Math.min(1, FADE_SPEED * dt);
        if (target === 1 && material.opacity > 0.98) material.opacity = 1;
        const faded = material.opacity < 1;
        if (material.transparent !== faded) {
          material.transparent = faded;
          material.depthWrite = !faded; // keeps the beam and markers behind it visible
          material.needsUpdate = true; // solid and see-through rock use different shaders
        }
      }
    },
  };
}
