import * as THREE from 'three';
import { ORBIT } from '../config/orbit';
import { SKY_BODIES, SKY_KEYS, VIEW } from '../config/view';
import { clamp01, lerp } from '../core/math';
import { hazeAmount, isTouchDevice } from './device';
import { createHaze } from './haze';
import { directionAt, shineAt } from './skyPath';

/** Nothing closer than this is hazy. */
const HAZE_NEAR = 55;

/** Sun, moon, sky and fog, all driven by how far the night has progressed. `glowShare` dims the glow around the sun and moon. */
export function createLighting(scene: THREE.Scene, glowShare = 1) {
  // The sun and moon share one light, because they are never up together and shadows are costly.
  const light = new THREE.DirectionalLight();
  light.castShadow = true;
  light.shadow.mapSize.setScalar(
    isTouchDevice ? VIEW.shadowMapSize.touch : VIEW.shadowMapSize.desktop,
  );
  light.shadow.bias = -0.0004;
  light.shadow.normalBias = 0.05;
  const cam = light.shadow.camera;
  cam.left = cam.bottom = -VIEW.shadowExtent;
  cam.right = cam.top = VIEW.shadowExtent;
  cam.near = 1;
  cam.far = VIEW.shadowReach + 110;
  const ambient = new THREE.HemisphereLight();
  const sky = new THREE.Color();
  const fog = new THREE.Fog(0);
  const haze = createHaze(SKY_BODIES.length);
  scene.background = sky;
  scene.fog = fog;
  scene.add(light, light.target, ambient, haze.mesh);

  const toLight = new THREE.Vector3();
  const right = new THREE.Vector3();
  const up = new THREE.Vector3();
  const offset = new THREE.Vector3();
  /** Middle of the shadow area. */
  const anchor = new THREE.Vector3();
  const middle = new THREE.Vector3();
  const { yaw } = VIEW.camera;
  const ahead = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw)).multiplyScalar(VIEW.shadowAhead);
  const glow = new THREE.Color();
  const a = new THREE.Color();
  const b = new THREE.Color();
  const inSpace = new THREE.Vector3(...ORBIT.sunlight.from).normalize();
  const blend = (out: THREE.Color, from: number, to: number, f: number): THREE.Color =>
    out.copy(a.set(from)).lerp(b.set(to), f);

  /** Puts the shadow area around what the camera looks at. */
  const castShadows = (focus: THREE.Vector3): void => {
    // Move the shadow area by whole shadow pixels, so shadow edges don't shimmer while flying.
    right.crossVectors(THREE.Object3D.DEFAULT_UP, toLight).normalize();
    up.crossVectors(toLight, right);
    const pixel = (VIEW.shadowExtent * 2) / light.shadow.mapSize.x;
    for (const axis of [right, up]) {
      const gap = offset.subVectors(focus, anchor).dot(axis);
      anchor.addScaledVector(axis, Math.round(gap / pixel) * pixel);
    }
    anchor.addScaledVector(toLight, offset.subVectors(focus, anchor).dot(toLight));
    light.target.position.copy(anchor);
    light.position.copy(anchor).addScaledVector(toLight, VIEW.shadowReach);
  };

  return {
    /** The direction of whatever casts shadows right now, if anything does. */
    toLight: (): THREE.Vector3 | null => (light.intensity > 0 ? toLight : null),
    /** `extraDistance` is how far the camera was moved back, which shouldn't add any haze. In orbit there is no night and no air. */
    update(progress: number, ship: THREE.Vector3, extraDistance: number, orbit = false): void {
      const focus = middle.copy(ship).add(ahead);
      haze.mesh.visible = !orbit;
      if (orbit) {
        sky.set(ORBIT.space);
        fog.near = 5000;
        fog.far = 6000;
        ambient.color.set(ORBIT.ambient.above);
        ambient.groundColor.set(ORBIT.ambient.below);
        ambient.intensity = ORBIT.ambient.intensity;
        light.color.set(ORBIT.sunlight.color);
        light.intensity = ORBIT.sunlight.intensity;
        toLight.copy(inSpace);
        return castShadows(focus);
      }
      let i = 0;
      while (i < SKY_KEYS.length - 2 && progress > SKY_KEYS[i + 1]!.t) i++;
      const from = SKY_KEYS[i]!;
      const to = SKY_KEYS[i + 1]!;
      const f = clamp01((progress - from.t) / (to.t - from.t));
      blend(sky, from.sky, to.sky, f);
      fog.color.copy(sky);
      fog.near = HAZE_NEAR + extraDistance;
      fog.far = fog.near + (lerp(from.hazeFar, to.hazeFar, f) - HAZE_NEAR) / hazeAmount;
      blend(ambient.color, from.ambient, to.ambient, f);
      ambient.groundColor.copy(ambient.color).multiplyScalar(0.55);
      ambient.intensity = lerp(from.ambientIntensity, to.ambientIntensity, f);

      light.intensity = 0;
      SKY_BODIES.forEach((body, n) => {
        const toward = directionAt(body, progress);
        const shine = shineAt(body, Math.asin(toward.y));
        haze.set(n, toward, blend(glow, body.glow[0], body.glow[1], shine.high), shine.glow * hazeAmount * glowShare);
        if (shine.light <= light.intensity) return;
        light.intensity = shine.light;
        blend(light.color, body.color[0], body.color[1], shine.high);
        toLight.copy(toward);
      });
      if (light.intensity > 0) castShadows(focus); // at twilight, nothing casts a shadow
    },
  };
}
