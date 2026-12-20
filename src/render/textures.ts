import * as THREE from 'three';
import { clamp, clamp01, lerp } from '../core/math';
import { createRng } from '../core/rng';
import { cells, fractal, noise } from './noise';

/**
 * Textures are made by code, once, and shared by all levels. Surface textures tile
 * seamlessly: red and green hold the slope of the surface, alpha how light it is.
 */
/** Phones get smaller ones, which also load faster. */
const SIZE = window.matchMedia('(pointer: coarse)').matches ? 256 : 512;

/** Height (in meters) and lightness (0.5 = unchanged) at a spot between 0 and 1. */
type Surface = (u: number, v: number) => { height: number; light: number };

function bake(meters: number, surface: Surface): THREE.DataTexture {
  const height = new Float32Array(SIZE * SIZE);
  const data = new Uint8Array(SIZE * SIZE * 4);
  for (let i = 0; i < height.length; i++) {
    const s = surface((i % SIZE) / SIZE, Math.floor(i / SIZE) / SIZE);
    height[i] = s.height;
    data[i * 4 + 3] = clamp01(s.light) * 255;
  }
  const at = (x: number, y: number): number => height[((y + SIZE) % SIZE) * SIZE + ((x + SIZE) % SIZE)]!;
  const run = (2 * meters) / SIZE;
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const i = (y * SIZE + x) * 4;
      data[i] = clamp(0.5 - (at(x + 1, y) - at(x - 1, y)) / run / 2, 0, 1) * 255;
      data[i + 1] = clamp(0.5 - (at(x, y + 1) - at(x, y - 1)) / run / 2, 0, 1) * 255;
    }
  }
  const texture = new THREE.DataTexture(data, SIZE, SIZE);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

/** Wind-blown sand with soft ripples. */
const sand: Surface = (u, v) => {
  const bend = fractal(u * 4, v * 4, 3, 0, 4);
  const ripple = Math.sin((u * 5 + v * 11 + bend * 1.6) * Math.PI * 2) * 0.5 + 0.5;
  const strength = clamp01((noise(u * 3, v * 3, 5, 3) - 0.3) * 2.2);
  const grain = noise(u * 170, v * 170, 9, 170);
  const blotch = fractal(u * 6, v * 6, 4, 20, 6);
  const speck = cells(u * 26, v * 26, 40, 26);
  const pebble = speck.id > 0.86 ? clamp01(1 - speck.first / 0.22) : 0;
  return {
    height: ripple ** 1.6 * 0.07 * strength + grain * 0.008 + pebble * 0.05,
    light: 0.5 + (blotch - 0.5) * 0.45 + (grain - 0.5) * 0.14 + (ripple - 0.5) * 0.1 * strength - pebble * 0.18,
  };
};

/** Stones of all sizes on packed dirt. */
const gravel: Surface = (u, v) => {
  const big = cells(u * 12, v * 12, 60, 12);
  const small = cells(u * 34, v * 34, 70, 34);
  const stone = (c: typeof big, share: number, size: number): number => (c.id > share ? Math.sqrt(clamp01(1 - (c.first / size) ** 2)) : 0);
  const a = stone(big, 0.55, 0.2 + big.id * 0.24);
  const b = stone(small, 0.3, 0.2 + small.id * 0.25);
  const dirt = fractal(u * 8, v * 8, 5, 80, 8);
  const shade = a > 0 ? (big.id * 37) % 1 : b > 0 ? (small.id * 37) % 1 : 0.4;
  return {
    height: Math.max(a * 0.16, b * 0.06) + dirt * 0.05,
    light: 0.5 + (dirt - 0.5) * 0.5 + (a > 0 || b > 0 ? (shade - 0.5) * 0.4 : -0.06),
  };
};

/** Dried mud with a net of cracks. */
const mud: Surface = (u, v) => {
  const bend = (fractal(u * 5, v * 5, 3, 90, 5) - 0.5) * 0.5;
  const net = cells(u * 7 + bend, v * 7 + bend, 100, 7);
  const crack = 1 - clamp01((net.second - net.first) / 0.09);
  const lumps = fractal(u * 6, v * 6, 5, 110, 6);
  const grit = noise(u * 120, v * 120, 130, 120);
  return {
    height: lumps * 0.55 - crack * 0.08 + grit * 0.012,
    light: 0.5 + (lumps - 0.5) * 0.7 + (net.id - 0.5) * 0.12 - crack * 0.26 + (grit - 0.5) * 0.1,
  };
};

/** Short grass in clumps, with the odd bare spot and clover. */
const grass: Surface = (u, v) => {
  const clump = cells(u * 15, v * 15, 300, 15);
  const small = cells(u * 44, v * 44, 310, 44);
  const blades = noise(u * 150, v * 60, 320, 30) * 0.5 + noise(u * 60, v * 150, 330, 30) * 0.5;
  const blotch = fractal(u * 5, v * 5, 4, 340, 5);
  const tuft = clamp01(1 - clump.first / 0.75);
  const fine = clamp01(1 - small.first / 0.8);
  return {
    height: tuft * 0.07 + fine * 0.025 + blades * 0.05 + blotch * 0.2,
    light: 0.5 + (blotch - 0.5) * 0.5 + (tuft - 0.45) * 0.09 + (fine - 0.45) * 0.08 + (blades - 0.5) * 0.5 + (clump.id - 0.5) * 0.1,
  };
};

/** Cliff face: thin level beds, broken up by a few upright cracks. `v` goes up. */
const rock: Surface = (u, v) => {
  const bend = fractal(u * 4, v * 4, 3, 200, 4) - 0.5;
  const bed = fractal(u * 3, v * 22 + bend * 3, 3, 210, 22);
  // A crack runs where this changes sign, and only in places.
  const side = Math.abs(noise(u * 9 + bend * 2, v * 2, 220, 18) - 0.5);
  const crack = clamp01(1 - side / 0.035) * clamp01((noise(u * 5, v * 4, 230, 20) - 0.45) * 4);
  const lumps = fractal(u * 5, v * 7, 5, 240, 35);
  const grit = noise(u * 120, v * 120, 250, 120);
  return {
    height: lumps * 0.5 + bed * 0.22 - crack * 0.1 + grit * 0.012,
    light: 0.5 + (lumps - 0.5) * 0.6 + (bed - 0.5) * 0.55 - crack * 0.16 + (grit - 0.5) * 0.1,
  };
};

/** Layers of stone. They are at the same height everywhere, like in real mesas. */
const STRATA = { meters: 48, size: 256 } as const;
const LAYERS = [
  { color: 0xb35a38, hard: 0.35 },
  { color: 0xcf8450, hard: 0.7 },
  { color: 0x97482f, hard: 0.1 },
  { color: 0xd99c66, hard: 0.85 },
  { color: 0xbf6a41, hard: 0.5 },
  { color: 0xe3b27a, hard: 1 },
  { color: 0xa6502f, hard: 0.25 },
] as const;

const strata = (() => {
  const rng = createRng(11);
  const rows: { color: THREE.Color; hard: number }[] = [];
  let kind = 0;
  while (rows.length < STRATA.size) {
    kind = (kind + rng.int(1, LAYERS.length - 1)) % LAYERS.length;
    const { color, hard } = LAYERS[kind]!;
    // Pale layers are thin.
    const meters = hard === 1 ? rng.range(0.35, 0.8) : rng.range(0.7, 3.2);
    const tone = new THREE.Color(color).offsetHSL(rng.range(-0.01, 0.01), 0, rng.range(-0.03, 0.03));
    for (let i = 0; i < (meters / STRATA.meters) * STRATA.size; i++) rows.push({ color: tone, hard });
  }
  return rows.slice(0, STRATA.size);
})();

/** How well the stone at this height stands up to the weather: hard layers stick out. 0 to 1. */
export function hardness(y: number): number {
  const at = (((y / STRATA.meters) % 1) + 1) * STRATA.size;
  const i = Math.floor(at);
  return lerp(strata[i % STRATA.size]!.hard, strata[(i + 1) % STRATA.size]!.hard, at - i);
}

function bakeStrata(): THREE.DataTexture {
  const data = new Uint8Array(STRATA.size * 4);
  strata.forEach(({ color }, i) => {
    const c = color.clone().convertLinearToSRGB();
    data.set([c.r * 255, c.g * 255, c.b * 255, 255], i * 4);
  });
  const texture = new THREE.DataTexture(data, 1, STRATA.size);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

const bakeAll = () => ({
  sand: bake(10, sand),
  gravel: bake(8, gravel),
  mud: bake(9, mud),
  rock: bake(9, rock),
  strata: bakeStrata(),
});
let baked: ReturnType<typeof bakeAll> | null = null;
export const getTextures = (): ReturnType<typeof bakeAll> => (baked ??= bakeAll());

let grassMap: THREE.DataTexture | null = null;
/** Only made once a level with meadows needs it. */
export const getGrassTexture = (): THREE.DataTexture => (grassMap ??= bake(7, grass));
