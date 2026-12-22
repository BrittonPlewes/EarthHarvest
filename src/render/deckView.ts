import * as THREE from 'three';
import { DECK, ESCAPE, SECTORS } from '../config/containment';
import { ORBIT } from '../config/orbit';
import { VIEW } from '../config/view';
import type { Vec2 } from '../core/math';
import type { GameSim } from '../core/sim';
import type { Containment } from '../systems/containment';
import { onCircle } from '../world/containment';
import { createGlobe, createStars } from './earth';
import { at, merged, painted } from './geometry';
import { modelMaterial, NEON, PAINT } from './modelMaterial';

const f = (n: number): string => n.toFixed(4);

/** Metal ribs with panes of glass between them, all worked out per pixel from where it is on the deck. */
function floorMaterial(sectors: number, withCells: boolean): THREE.MeshLambertMaterial {
  const material = new THREE.MeshLambertMaterial({ transparent: true, depthWrite: false });
  const { glass, glassAlpha, metal, dark } = ORBIT.floor;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uGlass: { value: new THREE.Color(glass) }, uMetal: { value: new THREE.Color(metal) }, uDark: { value: new THREE.Color(dark) } });
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vDeck;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvDeck = position.xz;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `#include <common>
        varying vec2 vDeck;
        uniform vec3 uGlass, uMetal, uDark;
        // 1 within half a width of a line, with a soft edge of one pixel.
        float line(float d, float w) { float e = fwidth(d) * 1.2 + 0.001; return 1.0 - smoothstep(w - e, w + e, abs(d)); }
        // How far to the nearest of a row of lines.
        float rows(float x, float every) { return (fract(x / every + 0.5) - 0.5) * every; }`,
      )
      .replace(
        '#include <color_fragment>',
        /* glsl */ `
        float r = length(vDeck);
        const float SECTOR = ${f((Math.PI * 2) / sectors)};
        float a = atan(vDeck.x, vDeck.y);
        float turn = rows(a, SECTOR);
        vec2 own = r * vec2(sin(turn), cos(turn));
        float cell = ${withCells ? `length(own - vec2(0.0, ${f(DECK.cells.at)})) - ${f(DECK.cells.radius)}` : '99.0'};
        float lock = length(own - vec2(0.0, ${f(DECK.airlock.at)}));
        // Heavy ribs that carry the deck, and thin ones between the panes.
        float rib = max(line(rows(a, SECTOR / 2.0) * r, 0.42), max(line(r - ${f(DECK.aisle + 0.5)}, 0.4), max(line(r - 63.0, 0.35), line(r - ${f(DECK.wall.at)}, 1.5))));
        rib *= step(0.6, cell);
        float thin = max(line(rows(a, SECTOR / (r > 34.0 ? ${f(48 / sectors)} : ${f(24 / sectors)})) * r, 0.07), line(rows(r, 6.5), 0.07));
        float plate = max(rib, max(line(cell, 0.75), max(1.0 - smoothstep(9.6, 9.7, r), smoothstep(74.4, 74.5, r))));
        plate = max(plate, 1.0 - smoothstep(${f(DECK.airlock.radius)}, ${f(DECK.airlock.radius + 0.05)}, lock));
        float solid = max(plate, thin * 0.8);
        vec3 steel = mix(uMetal, uDark, max(step(0.5, thin) * 0.6, line(rows(r, 1.6), 0.05) * 0.6));
        // Stripes around the airlocks: careful now.
        float hazard = step(${f(DECK.airlock.radius - 0.75)}, lock) * step(lock, ${f(DECK.airlock.radius)}) * step(0.5, fract(atan(own.x, own.y - ${f(DECK.airlock.at)}) * 3.8197));
        steel = mix(steel, vec3(1.0, 0.62, 0.12), hazard * 0.8);
        // A pale shine that lies across the panes.
        float sheen = smoothstep(0.55, 1.0, sin((vDeck.x * 0.8 + vDeck.y) * 0.09) * 0.5 + 0.5) * 0.09;
        diffuseColor = vec4(mix(uGlass, steel, solid), mix(${f(glassAlpha)} + sheen, 1.0, solid));`,
      );
  };
  material.customProgramCacheKey = () => `deck${sectors}`;
  return material;
}

/** A field that holds people in: brightest at the bottom, with rings running up it. `uFail` goes from 0 to 1 as it gives way. */
export function fieldMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uFail: { value: 0 }, uHolds: { value: new THREE.Color(ORBIT.field.holds) }, uFails: { value: new THREE.Color(ORBIT.field.fails) } },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform float uTime, uFail;
      uniform vec3 uHolds, uFails;
      varying vec2 vUv;
      void main() {
        float rings = pow(0.5 + 0.5 * sin(vUv.y * 34.0 - uTime * 2.4), 6.0);
        float shape = 0.1 + 0.32 * pow(1.0 - vUv.y, 3.0) + 0.12 * rings * (1.0 - vUv.y);
        float flicker = uFail > 0.0 ? step(0.35 + uFail * 0.6, fract(sin(floor(uTime * 24.0) * 12.9898) * 43758.5453)) * 1.8 : 1.0;
        gl_FragColor = vec4(mix(uHolds, uFails, min(1.0, uFail * 3.0)), shape * flicker * smoothstep(1.0, 0.85, vUv.y));
        #include <colorspace_fragment>
      }`,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

/** What both nights on board share: the glass floor above the turning Earth, and the edge of the deck. */
export function createHall(root: THREE.Object3D, gl: THREE.WebGLRenderer, sectors: number, cells: readonly Vec2[]) {
  const o = ORBIT.earth;
  const globe = createGlobe(gl, o.radius, new THREE.Vector3(...o.sunFrom).normalize());
  globe.earth.rotation.set(...o.lean);
  const stars = createStars(ORBIT.stars.count, ORBIT.stars.distance, ORBIT.stars.seed);
  stars.frustumCulled = false;
  const { yaw } = VIEW.camera;
  const toEarth = new THREE.Vector3(-Math.sin(yaw) * Math.cos(o.below), -Math.sin(o.below), -Math.cos(yaw) * Math.cos(o.below)).multiplyScalar(o.distance);

  const floor = new THREE.Mesh(new THREE.CircleGeometry(DECK.floor, 96).rotateX(-Math.PI / 2), floorMaterial(sectors, cells.length > 0));
  floor.receiveShadow = true;
  floor.renderOrder = -1;
  // The thick edge of the deck, its keel ribs below the glass, and the rims of the cells.
  const rim = new THREE.Mesh(
    merged([
      painted(new THREE.TorusGeometry(DECK.floor, 1.5, 10, 96), 0x767fae, at(0, -0.6, 0, Math.PI / 2), PAINT),
      painted(new THREE.TorusGeometry(DECK.floor + 1.3, 0.22, 6, 96), 0x8d7bff, at(0, -0.4, 0, Math.PI / 2), NEON),
      ...cells.map((c) => painted(new THREE.TorusGeometry(DECK.cells.radius, 0.34, 8, 48), 0xa9b2dc, at(c.x, 0.2, c.z, Math.PI / 2), PAINT)),
    ]),
    modelMaterial(),
  );
  rim.receiveShadow = true;
  root.add(globe.group, stars, floor, rim);
  return {
    /** Outside the mothership: these stay when it is gone. */
    space: [globe.group, stars] as readonly THREE.Object3D[],
    update(camera: THREE.Camera, time: number): void {
      stars.position.copy(camera.position);
      globe.group.position.copy(camera.position).add(toEarth);
      globe.group.position.x -= camera.position.x * o.parallax;
      globe.group.position.z -= camera.position.z * o.parallax;
      globe.earth.rotation.y = time * o.spin;
    },
    /** Everything in the scene is freed with it. Only the map of the Earth has to be let go here. */
    dispose: globe.dispose,
  };
}

/** The glowing doors of an airlock, which slide up, and the lamps on its frame. */
export function createDoor(lock: { angle: number }) {
  const door = new THREE.Mesh(
    new THREE.PlaneGeometry(7.4, 4.8).translate(0, 2.4, 0),
    new THREE.MeshBasicMaterial({ color: ORBIT.door.shut, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
  );
  const p = onCircle(lock.angle, DECK.hull);
  door.position.set(p.x, 0, p.z);
  door.rotation.y = lock.angle;
  const lamps = new THREE.Mesh(
    merged([-4.3, 4.3].map((x) => new THREE.SphereGeometry(0.45, 12, 8).translate(x, 6.5, 0.2))),
    new THREE.MeshBasicMaterial({ color: ORBIT.door.shut }),
  );
  lamps.position.copy(door.position);
  lamps.rotation.y = lock.angle;
  return { door, lamps };
}

/** The inside of the mothership during a containment leak: the fields around the cells, and the doors of the airlocks. */
export function createDeckView(root: THREE.Object3D, containment: Containment, gl: THREE.WebGLRenderer) {
  const hall = createHall(root, gl, SECTORS, containment.cells);
  const wall = new THREE.CylinderGeometry(DECK.cells.radius, DECK.cells.radius, ORBIT.field.height, 48, 1, true).translate(0, ORBIT.field.height / 2, 0);
  const cells = containment.cells.map((cell) => {
    const field = new THREE.Mesh(wall.clone(), fieldMaterial());
    field.position.set(cell.x, 0, cell.z);
    return { cell, field, failing: 0 };
  });
  wall.dispose();

  // Each airlock has a door that slides up, and a ring on the floor that fills while it gets ready to open.
  const locks = containment.airlocks.map((lock) => {
    const { door, lamps } = createDoor(lock);
    const dial = new THREE.Mesh(
      new THREE.RingGeometry(DECK.airlock.radius - 1.6, DECK.airlock.radius - 0.9, 48, 1).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0xffc23c, transparent: true, depthWrite: false }),
    );
    dial.position.set(lock.x, 0.08, lock.z);
    dial.rotation.y = lock.angle;
    const pieces = dial.geometry.index!.count;
    return { lock, door, lamps, dial, pieces, open: 0 };
  });
  root.add(...cells.map((c) => c.field), ...locks.flatMap((l) => [l.door, l.lamps, l.dial]));

  return {
    update(sim: GameSim, camera: THREE.Camera, time: number, dt: number): void {
      if (!sim.containment) return;
      hall.update(camera, time);
      for (const c of cells) {
        const { uTime, uFail } = c.field.material.uniforms;
        uTime!.value = time;
        if (c.cell.open) c.failing += dt / ORBIT.field.failSec;
        uFail!.value = Math.min(1, c.failing);
        c.field.visible = c.failing < 1;
      }
      for (const l of locks) {
        const { cycleSec, openSec } = l.lock;
        const cycling = cycleSec !== null;
        l.open += ((openSec > 0 ? 1 : 0) - l.open) * Math.min(1, dt * 14);
        l.door.scale.y = Math.max(0.001, 1 - l.open);
        l.door.position.y = 4.8 * l.open;
        const blink = Math.sin(time * 14) > 0;
        l.door.material.opacity = cycling && blink ? 0.6 : 0.3;
        l.lamps.material.color.set(openSec > 0 ? ORBIT.door.open : cycling && blink ? ORBIT.door.shut : 0x5a2030);
        l.dial.visible = cycling;
        if (cycling) l.dial.geometry.setDrawRange(0, Math.ceil((1 - cycleSec / ESCAPE.cycleSec) * (l.pieces / 6)) * 6);
      }
    },
    dispose: hall.dispose,
  };
}
