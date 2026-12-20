import * as THREE from 'three';
import type { Street, Streets } from '../world/streets';

/** Points along each side of the map. */
const SIZE = 1024;

/**
 * Where the streets are, as a strip of two rows: the first along x, for streets that run up the map,
 * the second along z. Each point holds the middle of the nearest street, its half width, and 1 for the avenue.
 */
export function createStreetMap({ along, across, avenue }: Streets, extent: number): THREE.DataTexture {
  const data = new Float32Array(SIZE * 2 * 4);
  const fill = (row: number, list: readonly Street[]): void => {
    for (let i = 0; i < SIZE; i++) {
      const v = ((i + 0.5) / SIZE) * 2 * extent - extent;
      const s = list.reduce((a, b) => (Math.abs(b.at - v) < Math.abs(a.at - v) ? b : a));
      data.set([s.at, s.halfWidth, s === avenue ? 1 : 0, 1], (row * SIZE + i) * 4);
    }
  };
  fill(0, along);
  fill(1, across);
  const map = new THREE.DataTexture(data, SIZE, 2, THREE.RGBAFormat, THREE.FloatType);
  map.magFilter = map.minFilter = THREE.NearestFilter;
  map.needsUpdate = true;
  return map;
}
