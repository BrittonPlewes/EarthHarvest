import * as THREE from 'three';
import { RODEO } from '../config/rodeo';
import type { RodeoLayout } from '../world/rodeo';
import type { Terrain } from '../world/terrain';
import { at, merged, painted } from './geometry';
import { MATTE, modelMaterial, PAINT, SATIN } from './modelMaterial';
import { bar, roundBox } from './models/shapes';

const { PI, sin, cos, ceil } = Math;
const WOOD = [0xc9a06a, 0xb88c58];
const RISER = 0xb8433a;
const FRAME = 0x7a8090;
/** Painted boards along the front wall, like the sponsors' signs at a real rodeo. */
const BOARDS = [0xf4efe6, 0xc8443a, 0x3f6fb5, 0xf2d06b];

/**
 * The stands, built row by row up the bank they sit on, and a painted wall along their front.
 * They follow the ground exactly, so the fans in them stand on a seat row. One draw call.
 */
export function createRodeoView(scene: THREE.Object3D, rodeo: RodeoLayout, terrain: Terrain): THREE.Mesh {
  const { bank } = rodeo;
  const parts: THREE.BufferGeometry[] = [];
  const spot = (a: number, r: number): [number, number, number] => {
    const x = rodeo.x + sin(a) * r;
    const z = rodeo.z + cos(a) * r;
    return [x, terrain.heightAt(x, z), z];
  };
  // Straight stretches all round but for the gate.
  const open = bank.gate / 2 + 0.06;
  const sweep = PI * 2 - open * 2;
  const stretches = ceil((sweep * bank.inner) / RODEO.stretch);
  const da = sweep / stretches;
  for (let s = 0; s < stretches; s++) {
    const a = open + (s + 0.5) * da;
    const yaw = a; // the long side runs along the ring
    const boards = (r: number): number => 2 * r * sin(da / 2) + 0.05;
    for (let r = bank.inner + 0.2, k = 0; r < bank.top - 0.2; r += RODEO.row, k++) {
      const [x, y, z] = spot(a, r + RODEO.row * 0.75);
      const [fx, fy, fz] = spot(a, r + RODEO.row * 0.2);
      // A seat, the board in front of it for feet, and the red riser below the seat.
      parts.push(painted(roundBox(boards(r + 0.75), 0.08, 0.36, 0.03), WOOD[k % 2]!, at(x, y + 0.42, z, 0, yaw), SATIN));
      parts.push(painted(roundBox(boards(r + 0.2), 0.05, 0.4, 0.02), WOOD[(k + 1) % 2]!, at(fx, fy + 0.04, fz, 0, yaw)));
      const [rx, ry, rz] = spot(a, r + RODEO.row * 0.93);
      parts.push(painted(roundBox(boards(r + 0.93), 0.5, 0.05, 0.02), RISER, at(rx, ry + 0.2, rz, 0, yaw), PAINT));
    }
    // A rail along the back, on posts.
    const [bx, by, bz] = spot(a, bank.top - 0.1);
    parts.push(bar([bx - cos(yaw) * boards(bank.top) * 0.5, by + 1.1, bz + sin(yaw) * boards(bank.top) * 0.5], [bx + cos(yaw) * boards(bank.top) * 0.5, by + 1.1, bz - sin(yaw) * boards(bank.top) * 0.5], 0.05, FRAME, PAINT));
    for (const side of [-0.5, 0.5]) {
      const px = bx + cos(yaw) * boards(bank.top) * side;
      const pz = bz - sin(yaw) * boards(bank.top) * side;
      parts.push(bar([px, terrain.heightAt(px, pz) - 0.2, pz], [px, by + 1.15, pz], 0.05, FRAME, PAINT));
    }
    // The wall along the front, with a painted board.
    const [wx, wy, wz] = spot(a, bank.inner - 0.15);
    parts.push(painted(roundBox(boards(bank.inner), 1.1, 0.15, 0.03), (_x, y) => (y > 0.38 || y < -0.38 ? 0xf4efe6 : BOARDS[s % BOARDS.length]!), at(wx, wy + 0.5, wz, 0, yaw), PAINT));
  }
  // A banner over the gate.
  const [lx, ly, lz] = spot(-open, bank.inner);
  const [qx, qy, qz] = spot(open, bank.inner);
  for (const [x, y, z] of [[lx, ly, lz], [qx, qy, qz]] as const) parts.push(bar([x, y - 0.2, z], [x, y + 5.4, z], 0.12, 0x6b4226, MATTE));
  parts.push(painted(roundBox(Math.hypot(qx - lx, qz - lz), 1.1, 0.12, 0.05), (x) => (Math.abs(x) < 3 ? 0xf2d06b : 0xc8443a), at((lx + qx) / 2, Math.max(ly, qy) + 4.8, (lz + qz) / 2), PAINT));

  const mesh = new THREE.Mesh(merged(parts), modelMaterial());
  mesh.castShadow = mesh.receiveShadow = true;
  scene.add(mesh);
  return mesh;
}
