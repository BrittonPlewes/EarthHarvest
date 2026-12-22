import * as THREE from 'three';
import { FESTIVAL } from '../config/festival';
import { LIGHTS } from '../config/lights';
import { OBSTACLES, SOLID, type SceneryKind } from '../config/props';
import { WRECKING } from '../config/structures';
import type { Structure } from '../entities/structure';
import type { LevelLayout, SceneryItem } from '../world/generateLevel';
import type { Terrain } from '../world/terrain';
import { at, drawn, instanced, merged } from './geometry';
import { createGround, createRoadMesh } from './groundView';
import { boulder } from './mesasView';
import { beamSpot, modelMaterial } from './modelMaterial';
import type { Biome } from '../config/level';
import { apartments, bench, brownstone, cinema, cornerShop, foodCart, glassTower, hotel, hydrant, officeTower, trafficLight, warehouse } from './models/city';
import { barn, farmhouse, fence, silo } from './models/farm';
import { oak, pine } from './models/plants';
import { church, store, streetLamp, townhouse, waterTower } from './models/town';
import { cactus, campfire, diner, dinerRemains, donutSign, fuelPump, fuelPumpRemains, lampPost, tent, tepee } from './models/buildings';
import { loft } from './models/shapes';
import { camperVan, flowerVan, truck } from './models/vehicles';
import { effigy, stage, trailer } from './models/festival';
import { floodlight } from './models/rodeo';
import { rallyStage } from './models/protest';
import { airlock, bulkhead, hullPlate, pylon } from './models/deck';
import { rockMaterial } from './surfaces';
import type { ViewArea } from './viewArea';

/** Two rounded stones. */
const rock = (): THREE.BufferGeometry => merged([boulder(1, at(0, 0.35, 0, 0.3, 0.4, 0, 1.05, 0.85, 0.95)), boulder(2, at(0.85, 0.12, 0.4, 0, 1, 0.5, 0.5))]);

export const GEOMETRY: Record<SceneryKind, () => THREE.BufferGeometry> = {
  cactus, rock, tent, tepee, camperVan, flowerVan, truck, diner, fuelPump, donutSign, lampPost, campfire, trailer, stage, effigy, floodlight, rallyStage,
  oak: () => oak(), pine, barn, silo, farmhouse, fence, townhouse, store, church, waterTower, streetLamp,
  brownstone, cornerShop, warehouse, cinema, apartments, hotel, officeTower, glassTower, trafficLight, hydrant, bench, foodCart,
  bulkhead, hullPlate, airlock, pylon,
};
/** Kinds that come in several colors. */
export const TINTS: Partial<Record<SceneryKind, readonly number[]>> = {
  tent: [0xf0643c, 0x3fa7a0, 0xf2b63c, 0x6fa04e, 0x5f7fd0],
  camperVan: [0xffffff, 0xffd9c8, 0xd8e0ff],
  townhouse: [0xffffff, 0xffe0b0, 0xbfe0e8, 0xf6c3b4, 0xd2e6b8],
  oak: [0xffffff, 0xe6f0c8, 0xfff0c0, 0xd8ead0],
  brownstone: [0xffffff, 0xf0d8c8, 0xe0e4f0, 0xfff0d0],
  apartments: [0xffffff, 0xe8f0ff, 0xffe6d8, 0xe6f2dc],
  warehouse: [0xffffff, 0xf0e8d8, 0xdcead8],
  officeTower: [0xffffff, 0xf0eadc, 0xdce4f0],
};
/** Buildings between the camera and the ship open up, so that the ship never disappears behind one. */
const OPENS_UP = new Set<SceneryKind>(SOLID);

/** Models may stick out this far beyond the shape that can be bumped into, like the crown of a tree. */
const OVERHANG = 4;

/** Something that stands still: where, and in which color. */
interface Placed {
  item: SceneryItem;
  model: THREE.InstancedMesh;
  matrix: THREE.Matrix4;
  tint: THREE.Color;
}

/** How a wreck is made out of the original model. Kinds in `REMAINS` get a new model instead. */
function wreckPose(kind: SceneryKind): THREE.Matrix4 {
  if (kind === 'tent' || kind === 'tepee' || kind === 'fence') return at(0, 0, 0, 0, 0.3, 0, 1.15, 0.16, 1.15); // flattened
  if (kind === 'donutSign' || kind === 'lampPost' || kind === 'streetLamp' || kind === 'floodlight') return at(0, 0.5, 0, Math.PI / 2 - 0.04); // toppled
  return at(0, -0.1, 0, 0, 0, 0.06, 1.06, 0.62, 0.98); // squashed
}

const REMAINS: Partial<Record<SceneryKind, () => THREE.BufferGeometry>> = { diner: dinerRemains, fuelPump: fuelPumpRemains };

/** A soft pool of light on the ground, far cheaper than a real light. */
const firelight = (color = 0xff8a2e): THREE.ShaderMaterial =>
  new THREE.ShaderMaterial({
    uniforms: { color: { value: new THREE.Color(color) } },
    vertexShader: /* glsl */ `
      varying vec2 vAt;
      void main() {
        vAt = position.xz;
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 color;
      varying vec2 vAt;
      void main() {
        float fade = max(1.0 - dot(vAt, vAt), 0.0);
        // Fades out gently at the rim, and gets brighter close to the fire.
        gl_FragColor = vec4(color, 0.2 * fade * fade + 0.4 * pow(fade, 8.0));
        #include <colorspace_fragment>
        // A little noise keeps the slow fade free of bands.
        gl_FragColor.a += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 128.0 * fade;
      }`,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

/** Everything that never moves, unless it gets wrecked. */
export function createSceneryView(scene: THREE.Object3D, layout: LevelLayout, terrain: Terrain, seed: number, structures: readonly Structure[], biome: Biome) {
  // The mothership has a floor of its own.
  if (biome !== 'orbit') scene.add(createGround(terrain, layout, seed, biome));
  if (layout.road && !layout.streets) scene.add(createRoadMesh(layout.road, terrain));
  const material = modelMaterial();
  const stone = rockMaterial();
  const leafy = modelMaterial({ seeThrough: true });
  const walls = modelMaterial({ seeThrough: true, wide: true });
  const place = (s: SceneryItem): THREE.Matrix4 => at(s.x, terrain.heightAt(s.x, s.z), s.z, 0, s.yaw, 0, s.scale);
  const models = new Set<THREE.InstancedMesh>();
  const addModel = (geometry: THREE.BufferGeometry, surface: THREE.Material, count: number): THREE.InstancedMesh => {
    const mesh = instanced(geometry, surface, count);
    models.add(mesh);
    scene.add(mesh);
    return mesh;
  };
  const spot = new THREE.Vector3();
  const standing = new Map<SceneryItem, Placed>();
  const remains: Partial<Record<SceneryKind, THREE.InstancedMesh>> = {};
  const shown = new Map<Structure, number>();
  /** Every item keeps its own color, which gets darker as it is damaged. */
  const tint = (out: THREE.Color, s: SceneryItem, light: number): THREE.Color => {
    const tints = TINTS[s.kind];
    return out.set(tints?.[Math.abs(Math.round(s.x * 7 + s.z * 13)) % tints.length] ?? 0xffffff).multiplyScalar(light);
  };
  for (const kind of Object.keys(GEOMETRY) as SceneryKind[]) {
    const items = [...layout.scenery, ...layout.backdrop].filter((s) => s.kind === kind);
    if (items.length === 0) continue;
    const surface = kind === 'rock' ? stone : kind === 'oak' || kind === 'pine' ? leafy : OPENS_UP.has(kind) ? walls : material;
    const model = addModel(GEOMETRY[kind](), surface, items.length);
    for (const item of items) standing.set(item, { item, model, matrix: place(item), tint: tint(new THREE.Color(), item, 1) });
    const left = structures.some((s) => s.item.kind === kind) && REMAINS[kind]?.();
    if (left) remains[kind] = addModel(left, material, items.length);
  }
  /** Changes the look of something that was damaged or wrecked. */
  const showDamage = (s: Structure): void => {
    const placed = standing.get(s.item);
    if (!placed) return;
    const left = remains[s.item.kind];
    const battered = !s.wrecked && s.health < s.def.health * WRECKING.batteredShare;
    placed.matrix.copy(place(s.item));
    if (s.wrecked && left) placed.model = left;
    else if (s.wrecked) placed.matrix.multiply(wreckPose(s.item.kind));
    else if (battered) placed.matrix.multiply(at(0, -0.05, 0, 0.02, 0, 0.04, 1, 0.94, 1));
    tint(placed.tint, s.item, s.wrecked ? (left ? 0.7 : 0.45) : battered ? 0.75 : 0.9);
  };
  /** Draws only what is in the picture. */
  let drawnVersion = -1;
  const redraw = (view: ViewArea): void => {
    drawnVersion = view.version;
    for (const m of models) m.count = 0;
    for (const { item, model, matrix, tint: color } of standing.values()) {
      const shape = OBSTACLES[item.kind];
      const size = ('radius' in shape ? shape.radius : Math.hypot(shape.halfWidth, shape.halfLength)) + OVERHANG;
      spot.setFromMatrixPosition(matrix);
      if (!view.sees(spot, size * item.scale, (shape.halfHeight * 2 + OVERHANG) * item.scale, true)) continue;
      model.setMatrixAt(model.count, matrix);
      model.setColorAt(model.count++, color);
    }
    for (const m of models) drawn(m);
  };

  const fires = layout.scenery
    .filter((s) => s.kind === 'campfire')
    .map((f) => ({ ...f, y: terrain.heightAt(f.x, f.z) }));
  const flame = (): THREE.BufferGeometry =>
    loft([{ at: 0.1, w: 0.2, d: 0.2 }, { at: 0.4, w: 0.4, d: 0.36 }, { at: 0.85, w: 0.22, d: 0.2, x: 0.06 }, { at: 1.4, w: 0.01, d: 0.01, x: 0.12 }], {
      sides: 10,
      smooth: 2,
    });
  const flames = instanced(flame(), new THREE.MeshBasicMaterial({ color: 0xffa52e }), fires.length);
  flames.castShadow = false;
  const glow = instanced(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), firelight(), fires.length);
  glow.castShadow = glow.receiveShadow = false;
  scene.add(flames, glow);

  // The burning effigy, until something knocks it down.
  const effigies = structures.filter((s) => s.item.kind === 'effigy');
  const burning = instanced(flame(), new THREE.MeshBasicMaterial({ color: 0xff9a3c }), effigies.length * FESTIVAL.flames.length);
  burning.castShadow = false;
  const blaze = instanced(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), firelight(), effigies.length);
  blaze.castShadow = blaze.receiveShadow = false;
  // Colored pools of light that sweep over each dance floor.
  const stages = structures.filter((s) => s.item.kind === 'stage');
  const pools = FESTIVAL.stageLights.colors.map((color) => {
    const pool = instanced(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), firelight(color), stages.length);
    pool.castShadow = pool.receiveShadow = false;
    return pool;
  });
  scene.add(burning, blaze, ...pools);

  return {
    update(time: number, view: ViewArea): void {
      const focus = view.ship;
      beamSpot.value.set(focus.x, terrain.heightAt(focus.x, focus.z), focus.z);
      let changed = drawnVersion !== view.version;
      for (const s of structures) {
        const look = s.wrecked ? -1 : s.health;
        if ((shown.get(s) ?? s.def.health) === look) continue;
        shown.set(s, look);
        showDamage(s);
        changed = true;
      }
      if (changed) redraw(view);
      fires.forEach((f, i) => {
        const flicker = 1 + Math.sin(time * 11 + i * 2) * 0.12 + Math.sin(time * 17 + i) * 0.08;
        flames.setMatrixAt(i, at(f.x, f.y, f.z, 0, time * 2, 0, 1, flicker, 1));
        glow.setMatrixAt(i, at(f.x, f.y + 0.12, f.z, 0, 0, 0, LIGHTS.campfire.reach * (0.9 + flicker * 0.1)));
      });
      flames.instanceMatrix.needsUpdate = true;
      glow.instanceMatrix.needsUpdate = true;
      burning.count = blaze.count = 0;
      effigies.forEach((e, i) => {
        if (e.wrecked) return;
        const turn = e.item.yaw;
        const k0 = FESTIVAL.effigyScale;
        FESTIVAL.flames.forEach(([x, y, z, size], k) => {
          const flicker = 1 + Math.sin(time * 9 + k * 1.7 + i) * 0.15 + Math.sin(time * 15 + k) * 0.1;
          const [wx, wz] = [(x * Math.cos(turn) + z * Math.sin(turn)) * k0, (z * Math.cos(turn) - x * Math.sin(turn)) * k0];
          const s = size * k0;
          burning.setMatrixAt(burning.count++, at(e.pos.x + wx, e.pos.y + y * k0, e.pos.z + wz, 0, time * 1.5 + k, 0, s, s * flicker, s));
        });
        blaze.setMatrixAt(blaze.count++, at(e.pos.x, e.pos.y + 0.15, e.pos.z, 0, 0, 0, LIGHTS.effigy.reach * 0.5 * (0.95 + Math.sin(time * 11) * 0.05)));
      });
      burning.instanceMatrix.needsUpdate = blaze.instanceMatrix.needsUpdate = true;
      const { radius, sweep, speed } = FESTIVAL.stageLights;
      pools.forEach((pool, k) => {
        pool.count = 0;
        for (const s of stages) {
          if (s.wrecked) continue;
          const a = time * speed * (k % 2 ? -1 : 1) + (k * Math.PI) / 2;
          const front = { x: s.pos.x + Math.sin(s.item.yaw) * 7, z: s.pos.z + Math.cos(s.item.yaw) * 7 };
          pool.setMatrixAt(pool.count++, at(front.x + Math.sin(a) * sweep, s.pos.y + 0.1 + k * 0.01, front.z + Math.cos(a * 1.3) * sweep * 0.6, 0, 0, 0, radius));
        }
        pool.instanceMatrix.needsUpdate = true;
      });
    },
  };
}
