import * as THREE from 'three';
import type { FindId } from '../config/finds';
import { propDef } from '../config/props';
import { lightOf } from '../config/lights';
import { GLOWS } from '../config/view';
import { getPursuer } from '../config/pursuers';
import { bearingTo } from './bearing';
import { clamp01, dist2d, lerp, type Vec3 } from '../core/math';
import type { GameSim } from '../core/sim';
import { brightness } from '../systems/dayClock';
import { isActive } from '../systems/vehicles';
import { instanced } from './geometry';

const MAX_GLOWS = 48;
const RED = new THREE.Color(0xff2a3c);
const BLUE = new THREE.Color(0x2f6bff);
const HEADLIGHT = new THREE.Color(0xffe6b0);
const WINDOWS = new THREE.Color(0xffa552);
const LAMP = new THREE.Color(0xffbe5c);
const FIRE = new THREE.Color(0xff7a2a);
/** What each rare find glows like. */
const FIND_GLOW: Record<FindId, THREE.Color> = {
  meteorite: new THREE.Color(0xff7b3a),
  cube: new THREE.Color(0x5ff2e0),
  orb: new THREE.Color(0xb565ff),
  idol: new THREE.Color(0xa8ff6a),
};
const MOTHERSHIP = new THREE.Color(0x1fd4ff);
const NEON = new THREE.Color(0xff5fae);

/**
 * Soft glows around sirens, headlights and the truck stop. A light just outside the picture
 * glows in from the nearest edge, fainter the further away it is.
 */
export function createGlowsView(scene: THREE.Object3D) {
  const material = new THREE.ShaderMaterial({
    // Placed straight onto the screen, where both axes run from -1 to 1.
    vertexShader: /* glsl */ `
      varying vec2 vAt;
      varying vec3 vGlow;
      void main() {
        vAt = position.xy;
        vGlow = instanceColor;
        gl_Position = vec4((instanceMatrix * vec4(position, 1.0)).xy, 0.0, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 vAt;
      varying vec3 vGlow;
      void main() {
        float fade = max(1.0 - length(vAt), 0.0);
        vec3 glow = vGlow * fade * fade;
        gl_FragColor = vec4(glow, max(glow.r, max(glow.g, glow.b)));
      }`,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcColorFactor,
    transparent: true,
    depthTest: false,
    depthWrite: false,
  });
  const mesh = instanced(new THREE.PlaneGeometry(2, 2), material, MAX_GLOWS);
  mesh.castShadow = mesh.receiveShadow = false;
  mesh.renderOrder = 5.6; // over the haze, under the signs above people's heads
  mesh.setColorAt(0, new THREE.Color()); // so that the shader knows about the colors from the start
  scene.add(mesh);

  // This one covers what is behind it, so that it stays cyan in front of an orange evening.
  const cover = material.clone();
  cover.blendDst = THREE.OneMinusSrcAlphaFactor;
  const beacon = instanced(new THREE.PlaneGeometry(2, 2), cover, 1);
  beacon.castShadow = beacon.receiveShadow = false;
  beacon.renderOrder = mesh.renderOrder + 0.01; // other lights don't wash it out
  beacon.setColorAt(0, new THREE.Color());
  scene.add(beacon);

  const seen = new THREE.Vector3();
  const matrix = new THREE.Matrix4();
  const color = new THREE.Color();

  const add = (
    camera: THREE.PerspectiveCamera,
    at: Vec3,
    glow: THREE.Color,
    { reach, size, strength }: { reach: number; size: number; strength: number },
    dim: number,
  ): void => {
    seen.set(at.x, at.y, at.z).applyMatrix4(camera.matrixWorldInverse);
    const depth = -seen.z;
    if (mesh.count >= MAX_GLOWS || depth < 5) return;
    // Half the width and height of the picture at that depth, in meters.
    const high = depth * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const wide = high * camera.aspect;
    const outside = Math.hypot(Math.max(Math.abs(seen.x) - wide, 0), Math.max(Math.abs(seen.y) - high, 0));
    const near = clamp01(1 - outside / reach);
    if (near === 0) return;
    // Grows from a small halo to the full glow as the light leaves the picture.
    const leaving = clamp01(Math.max(Math.abs(seen.x) / wide, Math.abs(seen.y) / high) * 4 - 3);
    const radius = size * lerp(GLOWS.inView.size, 1, leaving);
    const short = Math.min(1, camera.aspect);
    matrix.makeScale((radius * short) / camera.aspect, radius * short, 1);
    matrix.setPosition(Math.max(-1, Math.min(1, seen.x / wide)), Math.max(-1, Math.min(1, seen.y / high)), 0);
    mesh.setMatrixAt(mesh.count, matrix);
    mesh.setColorAt(mesh.count++, color.copy(glow).multiplyScalar(strength * near * dim * lerp(GLOWS.inView.strength, 1, leaving)));
  };

  /** A glow at the edge of the picture, in the direction of something far away, even if that is behind the camera. */
  const addBeacon = (camera: THREE.PerspectiveCamera, sim: GameSim, time: number, hint: number): void => {
    const { x, z } = sim.level.mothership;
    const { visible, angle } = bearingTo(camera, sim.ship.pos, { x, y: sim.terrain.heightAt(x, z), z });
    if (visible) return;
    beacon.count = 1;
    const { reach, size, far, near } = GLOWS.mothership;
    const [dx, dy] = [Math.cos(angle), -Math.sin(angle)];
    const k = Math.min(camera.aspect / Math.max(1e-6, Math.abs(dx)), 1 / Math.max(1e-6, Math.abs(dy)));
    const short = Math.min(1, camera.aspect);
    matrix.makeScale((size * short) / camera.aspect, size * short, 1);
    matrix.setPosition((dx * k) / camera.aspect, dy * k, 0);
    beacon.setMatrixAt(0, matrix);
    beacon.instanceMatrix.needsUpdate = true;
    const strength = lerp(near, far, clamp01(dist2d(sim.ship.pos, sim.level.mothership) / reach)) * (0.8 + 0.2 * Math.sin(time * 2.5));
    beacon.setColorAt(0, color.copy(MOTHERSHIP).multiplyScalar(strength * hint));
    beacon.instanceColor!.needsUpdate = true;
  };

  const spot = { x: 0, y: 0, z: 0 };
  return {
    /** `hint` is how much the mothership's glow shows, from 0 to 1. */
    update(sim: GameSim, camera: THREE.PerspectiveCamera, time: number, hint = 1): void {
      mesh.count = beacon.count = 0;
      const dim = lerp(1, GLOWS.inDaylight, brightness(sim.progress));
      if (!sim.briefed && hint > 0) addBeacon(camera, sim, time, hint);
      const sign = sim.layout.journey?.sign;
      if (sign) add(camera, { x: sign.x, y: sim.terrain.heightAt(sign.x, sign.z) + 7, z: sign.z }, LAMP, GLOWS.sign, dim);
      for (const p of sim.pursuit.pursuers) {
        if (!isActive(p)) continue;
        const { half, force } = getPursuer(p.def);
        // In step with the lights on the roof.
        const red = Math.floor(time * 7 + p.id * 0.5) % 2 === 0;
        if (force !== 'militia') add(camera, p.pos, red ? RED : BLUE, GLOWS.police, Math.max(dim, 0.6));
        const ahead = half.length + 2;
        spot.x = p.pos.x + Math.sin(p.yaw) * ahead;
        spot.y = p.pos.y;
        spot.z = p.pos.z + Math.cos(p.yaw) * ahead;
        if (p.air === 'grounded') add(camera, spot, HEADLIGHT, GLOWS.headlights, dim);
      }
      for (const p of sim.town.puddles) {
        if (p.kind !== 'fire') continue;
        const burning = clamp01((p.lifeSec - p.ageSec) / 3);
        add(camera, p.pos, FIRE, GLOWS.fire, Math.max(dim, 0.5) * burning * (0.9 + 0.1 * Math.sin(time * 13)));
      }
      for (const i of sim.items) {
        const find = i.kind === 'prop' ? propDef(i.prop).find : undefined;
        if (find) add(camera, i.pos, FIND_GLOW[find], GLOWS.finds, Math.max(dim, 0.5) * (0.8 + 0.2 * Math.sin(time * 2.5)));
      }
      for (const { item, pos, wrecked } of sim.town.structures) {
        const lamp = lightOf(item.kind)?.lamp;
        if (lamp && !wrecked) {
          add(camera, { x: pos.x, y: pos.y + lamp.height, z: pos.z }, LAMP, GLOWS.lamps, dim);
          continue;
        }
        if (wrecked || (item.kind !== 'diner' && item.kind !== 'donutSign')) continue;
        const sign = item.kind === 'donutSign';
        spot.x = pos.x;
        spot.y = pos.y + (sign ? 6 : 2);
        spot.z = pos.z;
        add(camera, spot, sign ? NEON : WINDOWS, GLOWS.truckStop, dim);
      }
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    },
  };
}
