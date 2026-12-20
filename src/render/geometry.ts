import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { MATTE, type Finish } from './modelMaterial';

/** One color, or a color for each triangle, given its middle (before it is moved into place). */
export type Paint = number | ((x: number, y: number, z: number) => number);

/** Colors a whole geometry and optionally moves it, ready to be merged with others. */
export function painted(geometry: THREE.BufferGeometry, paint: Paint, place?: THREE.Matrix4, finish: Finish = MATTE): THREE.BufferGeometry {
  const g = geometry.index ? geometry.toNonIndexed() : geometry;
  if (g !== geometry) geometry.dispose();
  g.deleteAttribute('uv');
  const p = g.getAttribute('position');
  const colors = new Float32Array(p.count * 3);
  const look = new Float32Array(p.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < p.count; i += 3) {
    if (typeof paint === 'number') c.set(paint);
    else {
      const middle = (get: (k: number) => number): number => (get(i) + get(i + 1) + get(i + 2)) / 3;
      c.set(paint(middle((k) => p.getX(k)), middle((k) => p.getY(k)), middle((k) => p.getZ(k))));
    }
    for (let k = i; k < i + 3; k++) {
      c.toArray(colors, k * 3);
      look[k * 3] = finish.gloss;
      look[k * 3 + 1] = finish.glow;
    }
  }
  if (place) g.applyMatrix4(place);
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  g.setAttribute('aLook', new THREE.BufferAttribute(look, 3));
  return g;
}

/** Joins painted pieces into one geometry, so a whole object is a single draw call. */
export function merged(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const out = mergeGeometries(parts);
  for (const p of parts) p.dispose();
  return out;
}

/** Covers the lowest part of a finished model in dust, fading out between two heights. */
export function dusty(model: THREE.BufferGeometry, from: number, to: number, amount = 0.5): THREE.BufferGeometry {
  const p = model.getAttribute('position');
  const look = model.getAttribute('aLook');
  for (let i = 0; i < p.count; i++) look.setZ(i, Math.max(0, (1 - (p.getY(i) - from) / (to - from)) * amount));
  return model;
}

export function at(x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx): THREE.Matrix4 {
  return new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
    new THREE.Vector3(sx, sy, sz),
  );
}

export function instanced(geometry: THREE.BufferGeometry, material: THREE.Material, count: number): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(geometry, material, count);
  // Always colored, also if it stays white. Otherwise a material that is shared between
  // colored and plain meshes gets looked up again for each of them, in every frame.
  mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(count * 3).fill(1), 3);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  // Instances move all over the map, so bounds from their first positions would be wrong.
  mesh.frustumCulled = false;
  return mesh;
}

/** Call after changing how many of something there are: empty meshes are skipped. */
export function drawn(mesh: THREE.InstancedMesh): void {
  mesh.visible = mesh.count > 0;
  mesh.instanceMatrix.needsUpdate = mesh.visible;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = mesh.visible;
}

/** Frees all GPU resources under an object. */
export function disposeTree(root: THREE.Object3D): void {
  root.traverse((o) => {
    if (o instanceof THREE.InstancedMesh) o.dispose();
    if (o instanceof THREE.Light) o.dispose();
    if (o instanceof THREE.Mesh || o instanceof THREE.LineSegments) {
      o.geometry.dispose();
      const materials: THREE.Material[] = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of materials) m.dispose();
    }
  });
  root.removeFromParent();
}
