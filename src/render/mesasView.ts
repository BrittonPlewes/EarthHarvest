import * as THREE from 'three';
import { MESA } from '../config/terrain';
import { VIEW } from '../config/view';
import type { Vec3 } from '../core/math';
import { mesaRing } from '../world/mesaShape';
import { lineHitsMesa, type Mesa, type Terrain } from '../world/terrain';

const RED = 0xb8603f;
const ORANGE = 0xd98a55;
const CAP = 0xf3cf95;
/** Thickness of the colored bands, in meters. */
const BAND = 3.2;
const FADED = 0.28;
const FADE_SPEED = 8;
/** How far toward the camera to look for rock in the way. */
const REACH = 60;

/** A layered rock, with exactly the shape that physics uses. */
function mesaGeometry(m: Mesa): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];
  const c = new THREE.Color();
  const triangle = (p: Vec3, q: Vec3, r: Vec3): void => {
    for (const v of [p, q, r]) {
      positions.push(v.x, v.y, v.z);
      colors.push(c.r, c.g, c.b);
    }
  };
  const bands = Math.max(1, Math.round(m.height / BAND));
  let lower = mesaRing(m, -MESA.sunk / m.height);
  for (let band = 0; band <= bands; band++) {
    const upper = mesaRing(m, band / bands);
    c.set(band % 2 ? ORANGE : RED);
    for (let i = 0; i < MESA.sides; i++) {
      const j = (i + 1) % MESA.sides;
      triangle(lower[i]!, lower[j]!, upper[j]!);
      triangle(lower[i]!, upper[j]!, upper[i]!);
    }
    lower = upper;
  }
  c.set(CAP);
  const middle = { x: m.x, y: m.top, z: m.z };
  for (let i = 0; i < MESA.sides; i++) triangle(middle, lower[i]!, lower[(i + 1) % MESA.sides]!);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

/** Mesas and cliffs. Any that stand between the camera and the ship turn see-through. */
export function createMesasView(scene: THREE.Object3D, terrain: Terrain) {
  const rocks = [...terrain.mesas, ...terrain.rim].map((mesa) => {
    const material = new THREE.MeshLambertMaterial({ vertexColors: true });
    const mesh = new THREE.Mesh(mesaGeometry(mesa), material);
    mesh.castShadow = mesh.receiveShadow = true;
    scene.add(mesh);
    return { mesa, material };
  });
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
