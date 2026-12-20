import * as THREE from 'three';
import type { Biome } from '../config/level';
import { CATCHES, OBSTACLE_KINDS, RACE, RACE_VIEW, ROADSIDE, SKYLINE, type CatchKind, type ObstacleKind } from '../config/race';
import { SKY_BODIES } from '../config/view';
import { clamp, clamp01, lerp } from '../core/math';
import { createRng } from '../core/rng';
import type { SceneryKind } from '../config/props';
import { wouldHit, type RaceSim } from '../systems/race';
import type { RoadSign } from '../systems/roadSigns';
import { createMesaShape } from '../world/mesaShape';
import type { Mesa } from '../world/terrain';
import { isTouchDevice } from './device';
import { at, disposeTree, drawn, instanced, painted } from './geometry';
import { createRoadMesh, groundNormal } from './groundView';
import { lightBeams } from './lightBeams';
import { createLighting } from './lighting';
import { mesaGeometry } from './mesasView';
import { modelMaterial } from './modelMaterial';
import { oak } from './models/plants';
import { camperVan, pickup, truck } from './models/vehicles';
import { fractal } from './noise';
import { BOARD, crates, OBSTACLE_MODELS, roadPost, signTexture } from './raceModels';
import { GEOMETRY, TINTS } from './sceneryView';
import { createSaucer } from './shipView';
import { directionAt } from './skyPath';
import { groundMaterial, LAND, meadowMaterial, rockMaterial, withValue } from './surfaces';

const GREEN = 0x7dff9a;
const ROAD_HALF_WIDTH = 4;
/** The road goes on behind the start and beyond the finish. */
const ENDS = { before: 70, after: 260 } as const;
/** Ground is drawn in rows across the road, with finer columns close to it. */
const COLUMNS = [0, 3, 6, 9, 12, 16, 20, 25, 31, 38, 46, 56, 68, 82, 98, 118, 142, 170, 205, 250] as const;
const ROW = 5;
const POST_GAP = 22;
/** The part of the way in which one land changes into the next. */
const CHANGE = [0.3, 0.68] as const;

const CATCH_MODELS: Record<CatchKind, { model: () => THREE.BufferGeometry; lift: number; nose: number; size: number }> = {
  crate: { model: crates, lift: 0, nose: 0, size: 2.1 },
  pickup: { model: () => pickup(0xe0a23c), lift: 0.8, nose: 2.5, size: 3.1 },
  camperVan: { model: camperVan, lift: 0, nose: 2.2, size: 3 },
  truck: { model: truck, lift: 0, nose: 4.5, size: 4.6 },
};

/** Something in many places along the road. Only the stretch around the ship is drawn. */
interface Strip {
  mesh: THREE.InstancedMesh;
  items: { s: number; matrix: THREE.Matrix4; color: number }[];
}

const smooth = (v: number): number => v * v * (3 - 2 * v);
const shine = (opacity: number): THREE.MeshBasicMaterial =>
  new THREE.MeshBasicMaterial({ color: GREEN, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false });

/** The sky, lighter toward the horizon, with the sun in it. */
function createSky() {
  const uniforms = { low: { value: new THREE.Color() }, high: { value: new THREE.Color() }, toSun: { value: new THREE.Vector3(0, -1, 0) }, stars: { value: 0 } };
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(300, 32, 20),
    new THREE.ShaderMaterial({
      uniforms,
      vertexShader: /* glsl */ `
        varying vec3 vRay;
        void main() {
          vRay = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 low, high, toSun;
        uniform float stars;
        varying vec3 vRay;
        void main() {
          vec3 ray = normalize(vRay);
          vec3 color = mix(low, high, smoothstep(0.02, 0.55, ray.y));
          // One star in some of the squares of a grid.
          vec2 grid = vec2(atan(ray.x, -ray.z), asin(ray.y)) * 42.0;
          vec2 id = floor(grid);
          float chance = fract(sin(dot(id, vec2(12.9898, 78.233))) * 43758.5453);
          vec2 spot = fract(vec2(chance * 91.7, chance * 47.3)) * 0.6 + 0.2;
          float star = smoothstep(0.09, 0.02, length(fract(grid) - spot)) * step(0.8, chance);
          color += star * stars * smoothstep(0.05, 0.3, ray.y);
          float toward = dot(ray, toSun);
          color = mix(color, vec3(1.0, 0.86, 0.55), smoothstep(0.9972, 0.9979, toward));
          gl_FragColor = vec4(color, 1.0);
          #include <colorspace_fragment>
        }`,
      side: THREE.BackSide,
      depthWrite: false,
      depthTest: false,
    }),
  );
  mesh.renderOrder = -10;
  mesh.frustumCulled = false;
  return { mesh, uniforms };
}

/** Draws a race. Reads it, and never changes it. Forward along the road is -z. */
export function createRaceView(race: RaceSim, seed: number, lands: { from: Biome; to: Biome }, signs: readonly RoadSign[]) {
  const scene = new THREE.Scene();
  const root = new THREE.Group();
  scene.add(root);
  const lighting = createLighting(scene, RACE_VIEW.glow);
  const sky = createSky();
  scene.add(sky.mesh);
  const camera = new THREE.PerspectiveCamera(RACE_VIEW.camera.fov, 1, 0.5, RACE_VIEW.far);
  const rng = createRng(seed ^ 0x1f123bb5);
  const { road } = race;
  const salt = seed % 1000;

  /** From 0 in the land that was left to 1 in the next one. */
  const arrival = (s: number): number => (lands.from === lands.to ? 0 : smooth(clamp01((s / RACE.length - CHANGE[0]) / (CHANGE[1] - CHANGE[0]))));
  // Cities are surrounded by green.
  const greenness = (s: number): number => lerp(lands.from === 'desert' ? 0 : 1, lands.to === 'desert' ? 0 : 1, arrival(s));
  const slope = (s: number): number => (road.middle(s + 1) - road.middle(s - 1)) / 2;
  const terrain = {
    heightAt(x: number, z: number): number {
      const away = Math.abs(x - road.middle(-z));
      const hills = (fractal(x / 60, z / 60, 3, salt) - 0.42) * 22 + away * 0.02;
      return road.height(-z) + hills * smooth(clamp01((away - 8) / 45));
    },
  };
  /** The turn of something that stands along the road. */
  const along = (s: number): number => -Math.atan(slope(s));

  // --- The land ---
  const maps: THREE.Texture[] = [];
  const addGround = (from: number, to: number, meadow: boolean): void => {
    const across = [...COLUMNS.slice(1).map((c) => -c).reverse(), ...COLUMNS];
    const rows = Math.ceil((to - from) / ROW) + 1;
    const n = across.length;
    const positions: number[] = [];
    const normals: number[] = [];
    const colors: number[] = [];
    const gravel: number[] = [];
    const indices: number[] = [];
    const paint = Object.fromEntries(Object.entries(LAND).map(([k, v]) => [k, new THREE.Color(v)])) as Record<keyof typeof LAND, THREE.Color>;
    const c = new THREE.Color();
    const g = new THREE.Color();
    for (let row = 0; row < rows; row++) {
      const s = from + row * ROW;
      for (const a of across) {
        const x = road.middle(s) + a;
        const z = -s;
        positions.push(x, terrain.heightAt(x, z), z);
        normals.push(...groundNormal(terrain, x, z));
        const tint = fractal(x / 46, z / 46, 3, salt + 9);
        c.copy(paint.sand).lerp(paint.redSand, clamp01((tint - 0.5) * 3)).lerp(paint.paleSand, clamp01((0.42 - tint) * 3));
        g.copy(paint.grass).lerp(paint.lushGrass, clamp01((tint - 0.46) * 3.5)).lerp(paint.dryGrass, clamp01((0.45 - tint) * 2.5));
        // Grass takes over in patches.
        const green = clamp01((greenness(s) - 0.5) * 2.4 + 0.5 + (tint - 0.5) * 2 * Math.sin(Math.PI * greenness(s)));
        c.lerp(g, greenness(s) === 0 ? 0 : greenness(s) === 1 ? 1 : green).toArray(colors, colors.length);
        gravel.push((meadow ? 0.5 : 0.62) * clamp01(1 - (Math.abs(a) - ROAD_HALF_WIDTH) / 5) * (meadow ? 1 : 1 - greenness(s)));
      }
    }
    for (let row = 0; row < rows - 1; row++) {
      for (let k = 0; k < n - 1; k++) {
        const i = row * n + k;
        indices.push(i, i + 1, i + n, i + n + 1, i + n, i + 1);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.setAttribute('aGravel', new THREE.Float32BufferAttribute(gravel, 1));
    geo.setIndex(indices);
    let material: THREE.Material;
    if (meadow) {
      // Nothing is plowed here.
      const blank = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
      blank.needsUpdate = true;
      material = meadowMaterial(blank, 1000);
    } else {
      withValue(geo, 'aMud', 0);
      material = groundMaterial();
    }
    const mesh = new THREE.Mesh(geo, material);
    mesh.receiveShadow = true;
    root.add(mesh);
  };
  const start = -ENDS.before;
  const end = RACE.length + ENDS.after;
  if (lands.from === lands.to) addGround(start, end, lands.to !== 'desert');
  else {
    // The real meadow begins where the sand has turned all green.
    const border = start + Math.round((RACE.length * CHANGE[lands.to !== 'desert' ? 1 : 0] - start) / ROW) * ROW;
    addGround(start, border, lands.from !== 'desert');
    addGround(border, end, lands.to !== 'desert');
  }
  const points = [];
  for (let s = start; s <= end; s += 8) points.push({ x: road.middle(s), z: -s });
  root.add(createRoadMesh({ points, halfWidth: ROAD_HALF_WIDTH }, terrain));

  // --- Beside the road ---
  const material = modelMaterial();
  const stone = rockMaterial();
  const strips: Strip[] = [];
  const addStrip = (geometry: THREE.BufferGeometry, surface: THREE.Material, items: Strip['items'], shadow: boolean): void => {
    if (items.length === 0) return geometry.dispose();
    const mesh = instanced(geometry, surface, items.length);
    mesh.castShadow = shadow;
    mesh.count = 0;
    root.add(mesh);
    strips.push({ mesh, items });
  };
  /** Nothing grows where something is built. */
  const isFree = (s: number): boolean => road.obstacles.every((o) => Math.abs(o.s - s) > OBSTACLE_KINDS[o.kind].depth + 4);
  const standing = new Map<SceneryKind, Strip['items']>();
  for (const biome of ['desert', 'rural', 'urban'] as const) {
    if (biome !== lands.from && biome !== lands.to) continue;
    for (const { kind, gap, from, to, scale } of ROADSIDE[biome]) {
      const items = standing.get(kind) ?? [];
      standing.set(kind, items);
      const tints = TINTS[kind];
      for (const side of [-1, 1]) {
        for (let s = start + rng.range(0, gap); s < end - 20; s += from === to ? gap : gap * rng.range(0.5, 1.5)) {
          const here = biome === 'desert' ? 1 - greenness(s) : lands.from === biome ? 1 - arrival(s) : arrival(s);
          // Closer to the road there are more.
          const away = lerp(from, to, rng.next() ** 1.6);
          const size = rng.range(scale[0], scale[1]);
          const color = tints?.[rng.int(0, tints.length - 1)] ?? 0xffffff;
          if (rng.next() >= here * here || !isFree(s)) continue;
          const x = road.middle(s) + side * away;
          const turn = from === to ? along(s) + Math.PI / 2 : gap > 100 ? side * -Math.PI / 2 + rng.range(-0.3, 0.3) : rng.range(0, 6.28);
          items.push({ s, matrix: at(x, terrain.heightAt(x, -s) - 0.05, -s, 0, turn, 0, size), color });
        }
      }
    }
  }
  for (const [kind, items] of standing) addStrip(kind === 'oak' ? oak(isTouchDevice) : GEOMETRY[kind](), kind === 'rock' ? stone : material, items, !isTouchDevice || kind !== 'fence');
  const posts: Strip['items'] = [];
  for (let s = start; s < end; s += POST_GAP) for (const side of [-1, 1]) posts.push({ s, matrix: at(road.middle(s) + side * 5.3, road.height(s), -s, 0, along(s)), color: 0xffffff });
  addStrip(roadPost(), material, posts, false);

  // Mesas, far enough from the road.
  for (let s = 0; s < end - 40; s += rng.range(45, 85)) {
    const side = rng.next() < 0.5 ? -1 : 1;
    const form = rng.next() < 0.3 ? 'spire' : 'butte';
    const radius = form === 'spire' ? rng.range(5, 7) : rng.range(12, 20);
    const spot = { x: road.middle(s) + side * (radius + rng.range(20, 75)), z: -s, radius, height: rng.range(20, 34), yaw: rng.range(0, 6.28) };
    if (greenness(s) > 0.25) continue;
    const base = terrain.heightAt(spot.x, spot.z);
    const mesa: Mesa = { ...spot, form, base, top: base + spot.height, shape: createMesaShape(spot, form, base, terrain.heightAt) };
    const mesh = new THREE.Mesh(mesaGeometry(mesa), stone);
    mesh.castShadow = mesh.receiveShadow = true;
    root.add(mesh);
  }

  // --- The city ahead ---
  const skyline = new THREE.Group();
  let hazy: THREE.MeshLambertMaterial | null = null;
  if (lands.to === 'urban' && lands.from !== 'urban') {
    const tall: SceneryKind[] = ['apartments', 'hotel', 'officeTower', 'glassTower'];
    const far = modelMaterial();
    far.fog = false;
    hazy = far;
    const placed = Array.from({ length: SKYLINE.towers }, (_, i) => {
      const x = ((i + rng.range(0.2, 0.8)) / SKYLINE.towers - 0.5) * SKYLINE.width;
      // The tallest ones in the middle.
      const kind = tall[Math.min(3, Math.floor(rng.range(0, 2.2) + 1.8 * (1 - Math.abs(x) / (SKYLINE.width / 2))))]!;
      return { kind, matrix: at(x, 0, rng.range(-30, 30), 0, rng.int(0, 3) * (Math.PI / 2), 0, SKYLINE.scale * rng.range(0.85, 1.15)) };
    });
    for (const kind of tall) {
      const mine = placed.filter((p) => p.kind === kind);
      if (mine.length === 0) continue;
      const mesh = instanced(GEOMETRY[kind](), far, mine.length);
      mesh.castShadow = mesh.receiveShadow = false;
      mine.forEach((p, i) => {
        mesh.setMatrixAt(i, p.matrix);
        mesh.setColorAt(i, new THREE.Color(SKYLINE.tint));
      });
      skyline.add(mesh);
    }
    // The land it stands on, so that it never floats above a hill.
    skyline.add(new THREE.Mesh(painted(new THREE.BoxGeometry(SKYLINE.width * 1.6, 80, 120), 0x4a5a40).translate(0, -40.5, 0), far));
  }
  root.add(skyline);

  // --- In the way ---
  const obstacles = (Object.keys(OBSTACLE_KINDS) as ObstacleKind[]).map((kind) => {
    const list = road.obstacles.filter((o) => o.kind === kind);
    const mesh = instanced(OBSTACLE_MODELS[kind](), material, Math.max(1, list.length));
    root.add(mesh);
    return { list, mesh };
  });
  /** Where an obstacle stands. One on the left is turned around, so that its model isn't inside out. */
  const placeOf = (o: (typeof road.obstacles)[number]): THREE.Matrix4 => {
    const matrix = at(road.middle(o.s), road.height(o.s), -o.s);
    if (o.side === -1) matrix.multiply(at(-BOARD.x * 2, 0, 0));
    if (!race.broken.has(o)) return matrix;
    if (o.kind === 'roadSign') return matrix.multiply(at(0, 0.2, 0, -1.35));
    if (o.kind === 'roadWorks') return matrix.multiply(at(0, -0.1, -2, -0.35, 0.12, 0.05));
    if (o.kind === 'powerLine') return matrix.multiply(at(0, -3.8, -1, -0.25));
    return matrix;
  };
  const faces = road.obstacles
    .filter((o) => o.kind === 'roadSign')
    .map((o, i) => {
      const map = signTexture(signs[i]!);
      maps.push(map);
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(BOARD.width, BOARD.height).translate(BOARD.x, BOARD.y, 0.13), new THREE.MeshBasicMaterial({ map }));
      mesh.matrixAutoUpdate = false;
      root.add(mesh);
      return { o, mesh };
    });
  // --- To snatch ---
  const traffic = (Object.keys(CATCHES) as CatchKind[]).map((kind) => {
    const list = race.targets.filter((t) => t.kind === kind);
    const mesh = instanced(CATCH_MODELS[kind].model(), material, Math.max(1, list.length));
    root.add(mesh);
    return { kind, list, mesh };
  });
  const headlights = lightBeams(0xffe9b0, 0.35, race.targets.length);
  const marks = instanced(new THREE.RingGeometry(0.86, 1, 40).rotateX(-Math.PI / 2), shine(0.7), race.targets.length);
  marks.castShadow = marks.receiveShadow = false;
  root.add(headlights, marks);

  // --- The ship ---
  const saucer = createSaucer();
  const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.9, RACE.beam.radius, 1, 28, 1, true), shine(0.35));
  const spot = new THREE.Mesh(new THREE.RingGeometry(RACE.beam.radius - 0.16, RACE.beam.radius, 48).rotateX(-Math.PI / 2), shine(0.8));
  const shade = new THREE.Mesh(new THREE.CircleGeometry(2.3, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x0a0618, transparent: true, opacity: 0.4, depthWrite: false }));
  // Where the ship will pass the next obstacle: how high something in the distance hangs is hard to judge.
  const through = (geometry: THREE.BufferGeometry, opacity: number): THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> => {
    const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ transparent: true, opacity, depthTest: false, depthWrite: false, fog: false }));
    mesh.renderOrder = 6; // also in front of what is in the way
    return mesh;
  };
  const outline = new THREE.Group();
  const rim = through(new THREE.RingGeometry(0.88, 1, 48), 1);
  const fill = through(new THREE.CircleGeometry(0.88, 48), 0.3);
  outline.add(fill, rim);
  root.add(saucer.ship, cone, spot, shade, outline);

  const pos = new THREE.Vector3();
  const eye = new THREE.Vector3();
  const look = new THREE.Vector3();
  const color = new THREE.Color();
  const night = new THREE.Color(0x0d1238);
  let drawnAt = -Infinity;
  let time = 0;
  let shake = 0;
  let crashes = 0;
  let outro = 0;

  return {
    scene,
    camera,
    resize(width: number, height: number): void {
      const { fov, portraitFov } = RACE_VIEW.camera;
      camera.aspect = width / height;
      camera.fov = lerp(portraitFov, fov, clamp01((camera.aspect - 0.5) / 0.9));
      camera.updateProjectionMatrix();
    },
    update(alpha: number, dt: number): void {
      time += dt;
      const { ship, prev, beam } = race;
      // After the finish it flies on by itself, into the distance.
      if (race.done) outro += dt * ship.speed * (1 + outro / 60);
      const s = lerp(prev.s, ship.s, alpha) + outro;
      const x = lerp(prev.x, ship.x, alpha);
      const y = lerp(prev.y, ship.y, alpha) + outro * 0.06;
      const middle = road.middle(s);
      const ground = road.height(s);
      pos.set(middle + x, ground + y, -s);

      if (race.crashes > crashes) shake = 1;
      crashes = race.crashes;
      shake = Math.max(0, shake - dt * 1.8);
      saucer.ship.position.copy(pos);
      saucer.ship.position.y += Math.sin(time * 2.6) * 0.1;
      saucer.ship.rotation.set(-0.12 + ship.vy * 0.018, time * 0.6, 0, 'ZXY');
      saucer.ship.rotation.z = -ship.vx * 0.022 + shake * Math.sin(time * 30) * 0.3;
      saucer.ship.visible = race.safeSec === 0 || Math.sin(time * 34) > -0.4;
      saucer.flash(shake);
      saucer.update(time);

      // The camera follows the road, so bends are felt.
      const view = RACE_VIEW.camera;
      const back = s - view.back;
      const ahead = s + view.lookAhead;
      eye.set(road.middle(back) + x * view.followX, Math.max(road.height(back), lerp(road.height(back), ground, 0.7)) + view.up + (y - RACE.start.y) * view.followY, -back);
      eye.x += Math.sin(time * 53) * shake * shake * 0.7;
      eye.y += Math.sin(time * 47) * shake * shake * 0.7;
      look.set(road.middle(ahead) * 0.75 + middle * 0.25 + x * view.followX * 0.7, lerp(ground, road.height(ahead), 0.6) + view.lookUp + (y - RACE.start.y) * 0.4, -ahead);
      camera.position.copy(eye);
      camera.lookAt(look);
      if (skyline.children.length > 0) {
        const near = clamp01(s / RACE.length);
        const far = s + lerp(SKYLINE.ahead[0], SKYLINE.ahead[1], near);
        skyline.position.set(road.middle(far) * 0.5 + middle * 0.5, ground - SKYLINE.sunk, -far);
        hazy?.emissive.copy((scene.fog as THREE.Fog).color).multiplyScalar(SKYLINE.haze);
        skyline.scale.setScalar(lerp(SKYLINE.grow, 1, near));
      }
      camera.rotateZ(clamp(road.bend(s) * -18, -0.08, 0.08));
      camera.updateMatrixWorld();

      const hour = lerp(RACE_VIEW.sky[0], RACE_VIEW.sky[1], race.progress);
      lighting.update(hour, pos, 0);
      sky.mesh.position.copy(camera.position);
      const { low, high, toSun, stars } = sky.uniforms;
      low.value.copy((scene.fog as THREE.Fog).color);
      high.value.copy(low.value).lerp(night, 0.6);
      stars.value = clamp01((0.88 - hour) / 0.1) * 0.9;
      const toward = directionAt(SKY_BODIES[0]!, hour);
      toSun.value.set(toward.x, toward.y, toward.z);

      // Which unmoving things are near enough only has to be worked out now and then.
      const near = (p: number): boolean => p > s - RACE_VIEW.behind - 6 && p < s + RACE_VIEW.ahead + 6;
      if (Math.abs(s - drawnAt) > 5) {
        drawnAt = s;
        for (const { mesh, items } of strips) {
          mesh.count = 0;
          for (const item of items) {
            if (!near(item.s)) continue;
            mesh.setMatrixAt(mesh.count, item.matrix);
            mesh.setColorAt(mesh.count++, color.set(item.color));
          }
          drawn(mesh);
        }
      }

      for (const { list, mesh } of obstacles) {
        mesh.count = 0;
        for (const o of list) {
          if (!near(o.s)) continue;
          mesh.setMatrixAt(mesh.count++, placeOf(o));
        }
        drawn(mesh);
      }
      for (const { o, mesh } of faces) {
        mesh.visible = near(o.s);
        if (mesh.visible) {
          mesh.matrix.copy(placeOf(o));
          mesh.matrixWorldNeedsUpdate = true;
        }
      }

      const { from, clear } = RACE_VIEW.outline;
      const next = road.obstacles.find((o) => o.s > s);
      const gap = next ? next.s - s : Infinity;
      outline.visible = gap < from && !race.done && race.safeSec === 0;
      if (next && outline.visible) {
        outline.position.set(road.middle(next.s) + x, road.height(next.s) + y, -next.s + OBSTACLE_KINDS[next.kind].depth);
        outline.scale.set(RACE.ship.x + 0.5, RACE.ship.y + 0.35, 1);
        const shown = clamp01((from - gap) / (from - clear)) * clamp01((gap - 4) / 8);
        for (const part of [rim, fill]) part.material.color.set(wouldHit(next, x, y) ? 0xff2a3a : GREEN);
        rim.material.opacity = shown;
        fill.material.opacity = shown * 0.3;
      }

      headlights.count = marks.count = 0;
      for (const { kind, list, mesh } of traffic) {
        mesh.count = 0;
        const { lift, nose, size } = CATCH_MODELS[kind];
        for (const t of list) {
          const here = lerp(t.prevS, t.s, alpha);
          if (t.lift === 1 || (t.lift === null && !near(here))) continue;
          const up = t.lift ?? 0;
          const tx = lerp(road.middle(here) + t.x, pos.x, smooth(up));
          const ty = lerp(road.height(here) + lift + 0.1, pos.y - 1, up * up);
          const tz = lerp(-here, pos.z, smooth(up));
          const pitch = Math.atan((road.height(here + 1) - road.height(here - 1)) / 2);
          mesh.setMatrixAt(mesh.count++, at(tx, ty, tz, -pitch, Math.PI + along(here) + up * 5, 0, 1 - up * 0.8));
          if (t.lift !== null) continue;
          const pulse = size * (1 + Math.sin(time * 6) * 0.06);
          marks.setMatrixAt(marks.count++, at(tx, road.height(here) + 0.35, tz, pitch, 0, 0, pulse));
          if (nose > 0) headlights.setMatrixAt(headlights.count++, at(tx, road.height(here) + 0.8, tz - nose, -0.04 + pitch, Math.PI + along(here), 0, 3.4, 1.6, 15));
        }
        drawn(mesh);
      }
      drawn(headlights);
      drawn(marks);

      const floor = ground + 0.32;
      cone.visible = beam.on;
      const reaches = y <= RACE.beam.reach;
      const bottom = reaches ? floor : pos.y - RACE.beam.reach;
      cone.position.set(pos.x, (pos.y - 0.7 + bottom) / 2, pos.z);
      cone.scale.y = Math.max(0.5, pos.y - 0.7 - bottom);
      spot.visible = reaches && !race.done;
      spot.position.set(pos.x, floor, pos.z);
      // As steep as the road, or half of them would sink into it.
      spot.rotation.x = shade.rotation.x = Math.atan((road.height(s + 1) - road.height(s - 1)) / 2);
      spot.material.opacity = beam.on ? 1 : 0.45;
      shade.position.set(pos.x, ground + 0.28, pos.z);
    },
    dispose(): void {
      for (const m of maps) m.dispose();
      disposeTree(root);
      for (const child of [...scene.children]) disposeTree(child);
    },
  };
}
