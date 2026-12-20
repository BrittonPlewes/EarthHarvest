import * as THREE from 'three';
import { CROPS, ROW_SPACING, type CropId } from '../config/countryside';
import { CRATER_RADIUS } from '../config/finds';
import { OBSTACLES } from '../config/props';
import { dist2d, type Vec2 } from '../core/math';
import { createRng } from '../core/rng';
import type { LevelLayout } from '../world/generateLevel';
import { roadGap } from '../world/road';
import type { Terrain } from '../world/terrain';
import { isTouchDevice } from './device';
import { at } from './geometry';
import { modelMaterial } from './modelMaterial';
import { cabbage, corn, wheat } from './models/farm';
import { oak, pine, tuft } from './models/plants';
import { noise } from './noise';
import { createScatter } from './scatterView';
import type { ViewArea } from './viewArea';

const PLANTS: Record<CropId, (simple: boolean) => THREE.BufferGeometry> = { corn, wheat, cabbage };
/** The woods that close in the valley: how far out they start and end, and the space for each tree. */
const WOODS = { from: 5, to: 66, spacing: 6.4 } as const;
/** Grass and flowers in the meadows, tried in this many spots. */
const MEADOW = { tufts: 5200, flowers: [0xfff6df, 0xffd84f, 0xb57bea], reach: 75 } as const;

/** Crops, meadow grass and the woods around the valley. Only for looks: nothing here can be bumped into. */
export function createCountrysideView(scene: THREE.Object3D, layout: LevelLayout, terrain: Terrain, halfSize: number, seed: number) {
  const rng = createRng(seed ^ 0x2c1b3c6d);
  const material = modelMaterial();
  const leafy = modelMaterial({ seeThrough: true });
  const onGround = (x: number, z: number, yaw: number, scale: number, tall = scale): THREE.Matrix4 => at(x, terrain.heightAt(x, z), z, 0, yaw, 0, scale, tall, scale);

  const inCrater = (p: Vec2): boolean => layout.craters.some((c) => dist2d(c, p) < CRATER_RADIUS);
  const crops: Record<CropId, THREE.Matrix4[]> = { corn: [], wheat: [], cabbage: [] };
  for (const f of layout.fields) {
    const [c, s] = [Math.cos(f.yaw), Math.sin(f.yaw)];
    const { step } = CROPS[f.crop];
    // Rows stand on the ridges that the ground draws, which are counted from the middle of the map.
    const start = f.x * c - f.z * s;
    const first = Math.ceil((start - f.width / 2 + 0.3) / ROW_SPACING);
    const last = Math.floor((start + f.width / 2 - 0.3) / ROW_SPACING);
    for (let row = first; row <= last; row++) {
      const right = row * ROW_SPACING - start;
      for (let forward = -f.length / 2 + 0.5; forward < f.length / 2 - 0.3; forward += step) {
        const [r, along] = [right + rng.range(-0.1, 0.1), forward + rng.range(-0.15, 0.15)];
        if (inCrater({ x: f.x + c * r + s * along, z: f.z - s * r + c * along })) continue;
        const size = rng.range(0.85, 1.15);
        crops[f.crop].push(onGround(f.x + c * r + s * along, f.z - s * r + c * along, rng.range(0, 6.3), size, size * rng.range(0.9, 1.1)));
      }
    }
  }

  const woods: { oak: THREE.Matrix4[]; pine: THREE.Matrix4[] } = { oak: [], pine: [] };
  const far = halfSize + WOODS.to;
  for (let gx = -far; gx < far; gx += WOODS.spacing) {
    for (let gz = -far; gz < far; gz += WOODS.spacing) {
      const p = { x: gx + rng.range(0, WOODS.spacing * 0.8), z: gz + rng.range(0, WOODS.spacing * 0.8) };
      if (Math.max(Math.abs(p.x), Math.abs(p.z)) < halfSize + WOODS.from || roadGap(layout.road, p) < 6) continue;
      const kind = noise(p.x / 24, p.z / 24, 7) > 0.52 ? 'pine' : 'oak';
      const size = rng.range(0.85, 1.35);
      woods[kind].push(onGround(p.x, p.z, rng.range(0, 6.3), size, size * rng.range(0.9, 1.15)));
    }
  }

  const solid = layout.scenery.map((i) => {
    const shape = OBSTACLES[i.kind];
    return { x: i.x, z: i.z, r: ('radius' in shape ? shape.radius : Math.hypot(shape.halfWidth, shape.halfLength)) * i.scale };
  });
  const isMeadow = (p: Vec2): boolean =>
    !inCrater(p) &&
    roadGap(layout.road, p) > 0.8 &&
    layout.fields.every((f) => dist2d(f, p) > Math.hypot(f.width, f.length) / 2) &&
    layout.lanes.every((lane) => lane.every((l) => dist2d(l, p) > 2.6)) &&
    solid.every((s) => dist2d(s, p) > s.r + 0.2);
  const grass: THREE.Matrix4[] = [];
  const flowers: THREE.Matrix4[][] = MEADOW.flowers.map(() => []);
  const wide = halfSize + 20;
  for (let i = 0; i < MEADOW.tufts; i++) {
    const p = { x: rng.range(-wide, wide), z: rng.range(-wide, wide) };
    if (!isMeadow(p)) continue;
    const place = onGround(p.x, p.z, rng.range(0, 6.3), rng.range(0.9, 1.7));
    // Flowers grow in patches of one color.
    const patch = noise(p.x / 15, p.z / 15, 31);
    if (patch > 0.6) flowers[Math.floor(noise(p.x / 40, p.z / 40, 47) * 2.99)]!.push(place);
    else grass.push(place);
  }

  // Phones get simpler plants without shadows. On a small screen that hardly shows.
  const shadows = !isTouchDevice;
  const scatters = [
    ...(Object.keys(crops) as CropId[]).filter((id) => crops[id].length > 0).map((id) => createScatter(scene, PLANTS[id](isTouchDevice), material, crops[id], { shadow: shadows && id === 'corn', size: 1, height: 2.3 })),
    createScatter(scene, oak(true), leafy, woods.oak, { shadow: false, size: 8, height: 0 }),
    createScatter(scene, pine(), leafy, woods.pine, { shadow: false, size: 8, height: 0 }),
    createScatter(scene, tuft(null), material, grass, { shadow: false, reach: MEADOW.reach, size: 1, height: 0 }),
    ...flowers.map((places, i) => createScatter(scene, tuft(MEADOW.flowers[i]!), material, places, { shadow: false, reach: MEADOW.reach, size: 1, height: 0 })),
  ];
  return {
    update(view: ViewArea): void {
      for (const s of scatters) s.update(view);
    },
  };
}
