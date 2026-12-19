import * as THREE from 'three';
import { SKY_KEYS, VIEW } from '../config/view';
import { clamp01, lerp } from '../core/math';
import { createHaze } from './haze';

/** Sun, moon, sky and fog, all driven by how far the night has progressed. */
export function createLighting(scene: THREE.Scene) {
  const sun = new THREE.DirectionalLight();
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(
    window.matchMedia('(pointer: coarse)').matches ? VIEW.shadowMapSize.touch : VIEW.shadowMapSize.desktop,
  );
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.05;
  const cam = sun.shadow.camera;
  cam.left = cam.bottom = -VIEW.shadowExtent;
  cam.right = cam.top = VIEW.shadowExtent;
  cam.near = 10;
  cam.far = 220;
  const ambient = new THREE.HemisphereLight();
  const sky = new THREE.Color();
  const glow = new THREE.Color();
  scene.background = sky;
  const fog = new THREE.Fog(0, 55, 190);
  scene.fog = fog;
  const haze = createHaze();
  scene.add(sun, sun.target, ambient, haze.mesh);

  const toSun = new THREE.Vector3();
  const right = new THREE.Vector3();
  const up = new THREE.Vector3();
  const offset = new THREE.Vector3();
  /** Middle of the shadow area. */
  const anchor = new THREE.Vector3();
  const middle = new THREE.Vector3();
  const { yaw } = VIEW.camera;
  const ahead = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw)).multiplyScalar(VIEW.shadowAhead);
  const a = new THREE.Color();
  const b = new THREE.Color();
  const blend = (out: THREE.Color, from: number, to: number, f: number): THREE.Color =>
    out.copy(a.set(from)).lerp(b.set(to), f);

  return {
    update(progress: number, ship: THREE.Vector3): void {
      const focus = middle.copy(ship).add(ahead);
      let i = 0;
      while (i < SKY_KEYS.length - 2 && progress > SKY_KEYS[i + 1]!.t) i++;
      const from = SKY_KEYS[i]!;
      const to = SKY_KEYS[i + 1]!;
      const f = clamp01((progress - from.t) / (to.t - from.t));

      blend(sky, from.sky, to.sky, f);
      fog.color.copy(sky);
      fog.far = lerp(from.hazeFar, to.hazeFar, f);
      blend(sun.color, from.sun, to.sun, f);
      sun.intensity = lerp(from.sunIntensity, to.sunIntensity, f);
      blend(ambient.color, from.ambient, to.ambient, f);
      ambient.groundColor.copy(ambient.color).multiplyScalar(0.55);
      ambient.intensity = lerp(from.ambientIntensity, to.ambientIntensity, f);

      const elevation = lerp(from.elevation, to.elevation, f);
      const azimuth = lerp(from.azimuth, to.azimuth, f);
      toSun.set(
        Math.sin(azimuth) * Math.cos(elevation),
        Math.sin(elevation),
        Math.cos(azimuth) * Math.cos(elevation),
      );
      haze.update(azimuth, blend(glow, from.glow, to.glow, f), lerp(from.glowStrength, to.glowStrength, f));
      // Move the shadow area by whole shadow pixels, so shadow edges don't shimmer while flying.
      right.crossVectors(THREE.Object3D.DEFAULT_UP, toSun).normalize();
      up.crossVectors(toSun, right);
      const pixel = (VIEW.shadowExtent * 2) / sun.shadow.mapSize.x;
      for (const axis of [right, up]) {
        const gap = offset.subVectors(focus, anchor).dot(axis);
        anchor.addScaledVector(axis, Math.round(gap / pixel) * pixel);
      }
      anchor.addScaledVector(toSun, offset.subVectors(focus, anchor).dot(toSun));
      sun.target.position.copy(anchor);
      sun.position.copy(anchor).addScaledVector(toSun, 100);
    },
  };
}
