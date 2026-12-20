import * as THREE from 'three';
import { FARM } from '../config/countryside';
import { clamp01, dist2d } from '../core/math';
import { YAW_STEPS } from '../world/countryside';
import type { LevelLayout } from '../world/generateLevel';
import { isTouchDevice } from './device';

/** Fields are drawn this far beyond their edge, so that blurring at the edge doesn't mix up their directions. */
const SPILL = 2.5;

/**
 * A picture of the whole map from above that tells the ground what is on it.
 * Red: dirt tracks. Green: plowed fields. Alpha: the direction of a field's rows.
 */
export function createLandMap(layout: LevelLayout, extent: number): THREE.DataTexture {
  const size = isTouchDevice ? 768 : 1024;
  const data = new Uint8Array(size * size * 4);
  const meters = (extent * 2) / size;
  /** Visits every pixel within a box. */
  const each = (x: number, z: number, reach: number, visit: (i: number, p: { x: number; z: number }) => void): void => {
    const range = (v: number): [number, number] => [Math.max(0, Math.floor((v - reach + extent) / meters)), Math.min(size - 1, Math.ceil((v + reach + extent) / meters))];
    const [fromX, toX] = range(x);
    const [fromZ, toZ] = range(z);
    for (let row = fromZ; row <= toZ; row++) {
      for (let col = fromX; col <= toX; col++) visit((row * size + col) * 4, { x: (col + 0.5) * meters - extent, z: (row + 0.5) * meters - extent });
    }
  };
  for (const f of layout.fields) {
    const [c, s] = [Math.cos(f.yaw), Math.sin(f.yaw)];
    each(f.x, f.z, Math.hypot(f.width, f.length) / 2 + SPILL, (i, p) => {
      const [dx, dz] = [p.x - f.x, p.z - f.z];
      const out = Math.max(Math.abs(dx * c - dz * s) - f.width / 2, Math.abs(dx * s + dz * c) - f.length / 2);
      if (out > SPILL) return;
      data[i + 1] = Math.max(data[i + 1]!, clamp01(0.5 - out / 1.4) * 255);
      data[i + 3] = Math.round((f.yaw / Math.PI) * YAW_STEPS);
    });
  }
  for (const lane of layout.lanes) {
    for (let n = 1; n < lane.length; n++) {
      const [a, b] = [lane[n - 1]!, lane[n]!];
      const length = dist2d(a, b);
      const reach = length / 2 + FARM.laneHalfWidth + 1;
      each((a.x + b.x) / 2, (a.z + b.z) / 2, reach, (i, p) => {
        const t = clamp01(((p.x - a.x) * (b.x - a.x) + (p.z - a.z) * (b.z - a.z)) / length ** 2);
        const d = Math.hypot(p.x - a.x - (b.x - a.x) * t, p.z - a.z - (b.z - a.z) * t);
        // Two wheel tracks, with some grass left in between.
        const track = clamp01((FARM.laneHalfWidth + 0.5 - d) / 0.9) * (0.5 + 0.5 * clamp01(d / 0.7));
        data[i] = Math.max(data[i]!, track * 255);
      });
    }
  }
  const texture = new THREE.DataTexture(data, size, size);
  texture.magFilter = texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}
