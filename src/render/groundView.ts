import * as THREE from 'three';
import type { Biome } from '../config/level';
import { TERRAIN } from '../config/terrain';
import { clamp01, dist2d, lerp, type Vec2 } from '../core/math';
import type { LevelLayout } from '../world/generateLevel';
import { nearestOnRoad, type Road } from '../world/road';
import type { Terrain } from '../world/terrain';
import { createLandMap } from './landMap';
import { fractal } from './noise';
import { createStreetMap } from './streetMap';
import { cityMaterial, groundMaterial, LAND, meadowMaterial, roadMaterial } from './surfaces';

/** Direction the ground faces, averaged over a tile, so light rolls smoothly over the hills. */
export function groundNormal(terrain: Pick<Terrain, 'heightAt'>, x: number, z: number): [number, number, number] {
  const e = TERRAIN.cell;
  const nx = (terrain.heightAt(x - e, z) - terrain.heightAt(x + e, z)) / (2 * e);
  const nz = (terrain.heightAt(x, z - e) - terrain.heightAt(x, z + e)) / (2 * e);
  const length = Math.hypot(nx, 1, nz);
  return [nx / length, 1 / length, nz / length];
}

/** What a spot of ground looks like. The color goes into `color`. */
type Painter = (p: Vec2, height: number, color: THREE.Color) => { gravel: number; mud: number };

/** How close a spot is to the side of the road, and to the middle of a camp or yard. */
function trodden(layout: LevelLayout, p: Vec2, yard: number): number {
  let stones = 0;
  for (const f of layout.flats) stones = Math.max(stones, yard * clamp01(1.3 - dist2d(f, p) / f.radius));
  if (layout.road) {
    const gap = nearestOnRoad(layout.road, p).distance - layout.road.halfWidth;
    stones = Math.max(stones, 0.75 * clamp01(1 - gap / 5));
  }
  return stones;
}

/** Sand, red around the rock it came from, with gravel and dried mud. */
function desertPainter(terrain: Terrain, layout: LevelLayout, salt: number): Painter {
  const sand = new THREE.Color(LAND.sand);
  const red = new THREE.Color(LAND.redSand);
  const pale = new THREE.Color(LAND.paleSand);
  const playa = new THREE.Color(LAND.playa);
  const rocks = [...terrain.mesas, ...terrain.rim, ...terrain.arches.flatMap((a) => a.feet)];
  return (p, height, c) => {
    const tint = fractal(p.x / 46, p.z / 46, 3, salt);
    const patch = fractal(p.x / 30, p.z / 30, 3, salt + 50);
    let nearRock = 0;
    for (const m of rocks) nearRock = Math.max(nearRock, 1 - (dist2d(m, p) - m.radius) / 9);
    c.copy(sand).lerp(red, clamp01((tint - 0.5) * 3)).lerp(pale, clamp01((height - 0.45) * 1.3 + (0.42 - tint) * 2));
    // A dry lakebed: pale, cracked clay with a soft edge.
    const lakebed = layout.playa ? clamp01((layout.playa.radius - dist2d(layout.playa, p)) / 14 + fractal(p.x / 18, p.z / 18, 2, salt + 9) * 0.5 - 0.25) : 0;
    if (lakebed > 0) {
      c.lerp(playa, lakebed * 0.85);
      return { gravel: Math.min(1, trodden(layout, p, 0.62)) * (1 - lakebed), mud: lakebed };
    }
    c.lerp(red, clamp01(nearRock) * 0.45);
    const stones = Math.max(clamp01((patch - 0.56) * 5) + clamp01(nearRock) * 0.45, trodden(layout, p, 0.62));
    // Water gathers, and dries up, in low and level places.
    return { gravel: Math.min(1, stones), mud: clamp01((0.36 - height) * 4) * clamp01((0.56 - patch) * 6) * (1 - clamp01(nearRock)) };
  };
}

/** Grass: lush in the hollows and dry on the hilltops. Yards and roadsides are worn down to the dirt. */
function meadowPainter(layout: LevelLayout, salt: number): Painter {
  const [grass, lush, dry] = [LAND.grass, LAND.lushGrass, LAND.dryGrass].map((c) => new THREE.Color(c)) as [THREE.Color, THREE.Color, THREE.Color];
  return (p, height, c) => {
    const tint = fractal(p.x / 52, p.z / 52, 3, salt);
    c.copy(grass).lerp(lush, clamp01((tint - 0.46) * 3.5 + (0.4 - height))).lerp(dry, clamp01((height - 0.5) * 1.2 + (0.45 - tint) * 2.2));
    // The rodeo ring and the walk in front of the stands are bare dirt.
    const ring = layout.rodeo ? clamp01((layout.rodeo.bank.inner - dist2d(layout.rodeo, p)) / 1.5) : 0;
    return { gravel: Math.max(ring, trodden(layout, p, 0.5)), mud: 0 };
  };
}

/** Grass in the parks, worn paving between buildings, asphalt in parking lots. Streets and sidewalks are drawn by the material. */
function cityPainter(layout: LevelLayout, salt: number): Painter {
  const covers = { grass: new THREE.Color(LAND.grass), paving: new THREE.Color(0x9d968f), asphalt: new THREE.Color(0x5a5762) };
  const lush = new THREE.Color(LAND.lushGrass);
  return (p, _height, c) => {
    const lot = layout.lots.find((l) => p.x >= l.x0 - 1 && p.x <= l.x1 + 1 && p.z >= l.z0 - 1 && p.z <= l.z1 + 1);
    c.copy(covers[lot?.cover ?? 'paving']);
    if (lot?.cover === 'grass') c.lerp(lush, clamp01((fractal(p.x / 30, p.z / 30, 3, salt) - 0.4) * 2.5));
    return { gravel: 0, mud: 0 };
  };
}

/** The hills, drawn from the same grid of heights that physics uses. */
export function createGround(terrain: Terrain, layout: LevelLayout, seed: number, biome: Biome): THREE.Mesh {
  const { tiles, extent, heights } = terrain.grid;
  const size = (extent * 2) / tiles;
  const n = tiles + 1;
  const positions = new Float32Array(n * n * 3);
  const normals = new Float32Array(n * n * 3);
  const colors = new Float32Array(n * n * 3);
  const gravel = new Float32Array(n * n);
  const mud = new Float32Array(n * n);
  const c = new THREE.Color();
  const salt = seed % 1000;
  const paint = biome === 'desert' ? desertPainter(terrain, layout, salt) : biome === 'urban' ? cityPainter(layout, salt) : meadowPainter(layout, salt);
  const { hills, bumps } = terrain.land;
  for (let i = 0; i < n * n; i++) {
    const p = { x: (i % n) * size - extent, z: Math.floor(i / n) * size - extent };
    const y = heights[i]!;
    positions.set([p.x, y, p.z], i * 3);
    normals.set(groundNormal(terrain, p.x, p.z), i * 3);
    const look = paint(p, y / (hills.height + bumps.height), c);
    c.toArray(colors, i * 3);
    gravel[i] = look.gravel;
    mud[i] = look.mud;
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
  const material = layout.streets
    ? cityMaterial(createStreetMap(layout.streets, extent), extent)
    : biome === 'desert'
      ? groundMaterial()
      : meadowMaterial(createLandMap(layout, extent), extent);
  const mesh = new THREE.Mesh(geo, material);
  mesh.receiveShadow = true;
  return mesh;
}

/** Pieces along each stretch of road. */
const ROAD_CUTS = 4;

/** The road: a ribbon of asphalt with painted lines, laid over the ground. */
export function createRoadMesh({ points, halfWidth }: Road, terrain: Pick<Terrain, 'heightAt'>): THREE.Mesh {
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
