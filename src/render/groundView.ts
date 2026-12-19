import * as THREE from 'three';
import { TERRAIN } from '../config/terrain';
import { clamp01, dist2d, lerp } from '../core/math';
import type { LevelLayout } from '../world/generateLevel';
import { nearestOnRoad, type Road } from '../world/road';
import type { Terrain } from '../world/terrain';
import { fractal } from './noise';
import { groundMaterial, LAND, roadMaterial } from './surfaces';

/** Direction the ground faces, averaged over a tile, so light rolls smoothly over the hills. */
function groundNormal(terrain: Terrain, x: number, z: number): [number, number, number] {
  const e = TERRAIN.cell;
  const nx = (terrain.heightAt(x - e, z) - terrain.heightAt(x + e, z)) / (2 * e);
  const nz = (terrain.heightAt(x, z - e) - terrain.heightAt(x, z + e)) / (2 * e);
  const length = Math.hypot(nx, 1, nz);
  return [nx / length, 1 / length, nz / length];
}

/** The hills, drawn from the same grid of heights that physics uses. */
export function createGround(terrain: Terrain, layout: LevelLayout, seed: number): THREE.Mesh {
  const { tiles, extent, heights } = terrain.grid;
  const size = (extent * 2) / tiles;
  const n = tiles + 1;
  const positions = new Float32Array(n * n * 3);
  const normals = new Float32Array(n * n * 3);
  const colors = new Float32Array(n * n * 3);
  const gravel = new Float32Array(n * n);
  const mud = new Float32Array(n * n);
  const sand = new THREE.Color(LAND.sand);
  const red = new THREE.Color(LAND.redSand);
  const pale = new THREE.Color(LAND.paleSand);
  const c = new THREE.Color();
  const rocks = [...terrain.mesas, ...terrain.rim, ...terrain.arches.flatMap((a) => a.feet)];
  const salt = seed % 1000;
  for (let i = 0; i < n * n; i++) {
    const p = { x: (i % n) * size - extent, z: Math.floor(i / n) * size - extent };
    const y = heights[i]!;
    positions.set([p.x, y, p.z], i * 3);
    normals.set(groundNormal(terrain, p.x, p.z), i * 3);

    const height = y / (TERRAIN.hills.height + TERRAIN.bumps.height);
    const tint = fractal(p.x / 46, p.z / 46, 3, salt);
    const patch = fractal(p.x / 30, p.z / 30, 3, salt + 50);
    // Red dust collects around the rock it came from.
    let nearRock = 0;
    for (const m of rocks) nearRock = Math.max(nearRock, 1 - (dist2d(m, p) - m.radius) / 9);
    c.copy(sand).lerp(red, clamp01((tint - 0.5) * 3)).lerp(pale, clamp01((height - 0.45) * 1.3 + (0.42 - tint) * 2));
    c.lerp(red, clamp01(nearRock) * 0.45);
    c.toArray(colors, i * 3);

    let stones = clamp01((patch - 0.56) * 5) + clamp01(nearRock) * 0.45;
    for (const f of layout.flats) stones = Math.max(stones, 0.62 * clamp01(1.3 - dist2d(f, p) / f.radius));
    if (layout.road) {
      const gap = nearestOnRoad(layout.road, p).distance - layout.road.halfWidth;
      stones = Math.max(stones, 0.75 * clamp01(1 - gap / 5));
    }
    gravel[i] = Math.min(1, stones);
    // Water gathers, and dries up, in low and level places.
    mud[i] = clamp01((0.36 - height) * 4) * clamp01((0.56 - patch) * 6) * (1 - clamp01(nearRock));
  }
  const indices: number[] = [];
  for (let row = 0; row < tiles; row++) {
    for (let col = 0; col < tiles; col++) {
      const i = row * n + col;
      indices.push(i, i + n, i + 1, i + n + 1, i + 1, i + n);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setAttribute('aGravel', new THREE.BufferAttribute(gravel, 1));
  geo.setAttribute('aMud', new THREE.BufferAttribute(mud, 1));
  geo.setIndex(indices);
  const mesh = new THREE.Mesh(geo, groundMaterial());
  mesh.receiveShadow = true;
  return mesh;
}

/** Pieces along each stretch of road. */
const ROAD_CUTS = 4;

/** The road: a ribbon of asphalt with painted lines, laid over the ground. */
export function createRoadMesh({ points, halfWidth }: Road, terrain: Terrain): THREE.Mesh {
  const positions: number[] = [];
  const colors: number[] = [];
  const normals: number[] = [];
  const edges: number[] = [];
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
      for (const p of [a, c, b, b, c, d]) normals.push(...groundNormal(terrain, p[0], p[2]));
      for (const across of [from, from, to, to, from, to]) edges.push(Math.abs(across) / halfWidth);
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
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('aEdge', new THREE.Float32BufferAttribute(edges, 1));
  const mesh = new THREE.Mesh(geo, roadMaterial());
  mesh.receiveShadow = true;
  return mesh;
}
