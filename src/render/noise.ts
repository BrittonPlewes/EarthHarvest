/** Smooth random values for looks only. Nothing here affects how the game plays. */

const hash = (x: number, y: number, z: number): number => {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const ease = (t: number): number => t * t * (3 - 2 * t);
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;

/** 0 to 1, changing over about one unit of distance. Repeats after `period` units in x and y, if given. */
export function noise(x: number, y: number, z = 0, period = 0): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const iz = Math.floor(z);
  const wrap = (i: number): number => (period ? ((i % period) + period) % period : i);
  const x0 = wrap(ix);
  const x1 = wrap(ix + 1);
  const y0 = wrap(iy);
  const y1 = wrap(iy + 1);
  const fx = ease(x - ix);
  const fy = ease(y - iy);
  const layer = (k: number): number =>
    mix(mix(hash(x0, y0, k), hash(x1, y0, k), fx), mix(hash(x0, y1, k), hash(x1, y1, k), fx), fy);
  return z === iz ? layer(iz) : mix(layer(iz), layer(iz + 1), ease(z - iz));
}

/** Several sizes of noise on top of each other. */
export function fractal(x: number, y: number, octaves: number, z = 0, period = 0): number {
  let sum = 0;
  let size = 0.5;
  let total = 0;
  for (let o = 0; o < octaves; o++) {
    const k = 2 ** o;
    sum += noise(x * k, y * k, z * k + o * 17, period * k) * size;
    total += size;
    size /= 2;
  }
  return sum / total;
}

/** Distances to the closest and second closest of randomly scattered points, and a random value for the closest one. */
export function cells(x: number, y: number, salt: number, period: number): { first: number; second: number; id: number } {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  let first = 9;
  let second = 9;
  let id = 0;
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const cx = (((ix + dx) % period) + period) % period;
      const cy = (((iy + dy) % period) + period) % period;
      const d = Math.hypot(ix + dx + hash(cx, cy, salt) - x, iy + dy + hash(cx, cy, salt + 1) - y);
      if (d < first) {
        second = first;
        first = d;
        id = hash(cx, cy, salt + 2);
      } else if (d < second) second = d;
    }
  }
  return { first, second, id };
}
