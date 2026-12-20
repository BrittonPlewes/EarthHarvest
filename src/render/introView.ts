import * as THREE from 'three';
import { INTRO } from '../config/intro';
import { createRng } from '../core/rng';
import { disposeTree } from './geometry';
import { createSaucer } from './shipView';

// Shared by the land, the clouds and the night lights: smooth 3D noise on the surface of the globe.
const NOISE = /* glsl */ `
float hash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float noise(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y),
    f.z);
}
float fbm(vec3 p) {
  float sum = 0.0, amp = 0.5;
  for (int i = 0; i < 5; i++) { sum += noise(p) * amp; p *= 2.03; amp *= 0.5; }
  return sum;
}`;

const SURFACE_VERTEX = /* glsl */ `
varying vec3 vSpot;
varying vec3 vNormal;
varying vec3 vView;
void main() {
  vSpot = position;
  vNormal = normalize(mat3(modelMatrix) * normal);
  vec4 world = modelMatrix * vec4(position, 1.0);
  vView = normalize(cameraPosition - world.xyz);
  gl_Position = projectionMatrix * viewMatrix * world;
}`;

const EARTH_FRAGMENT = /* glsl */ `
uniform vec3 uSun;
uniform float uRadius;
varying vec3 vSpot;
varying vec3 vNormal;
varying vec3 vView;
${NOISE}
void main() {
  vec3 p = normalize(vSpot);
  float h = fbm(p * 2.2 + 4.0) + 0.18 * fbm(p * 9.0);
  float land = smoothstep(0.56, 0.59, h);
  float lat = abs(p.y);
  vec3 deep = vec3(0.04, 0.16, 0.38), shallow = vec3(0.09, 0.36, 0.6);
  vec3 sea = mix(deep, shallow, smoothstep(0.42, 0.57, h));
  vec3 green = vec3(0.22, 0.45, 0.2), dry = vec3(0.62, 0.52, 0.32);
  vec3 ground = mix(green, dry, smoothstep(0.45, 0.75, fbm(p * 5.0 + 9.0)) * (1.0 - smoothstep(0.55, 0.8, lat)));
  vec3 color = mix(sea, ground, land);
  color = mix(color, vec3(0.92, 0.95, 1.0), smoothstep(0.93, 0.95, lat + 0.05 * fbm(p * 8.0)));
  float light = dot(vNormal, normalize(uSun));
  float day = smoothstep(-0.12, 0.25, light);
  // Shine on the sea where the sun is reflected.
  vec3 halfway = normalize(normalize(uSun) + vView);
  float glint = pow(max(dot(vNormal, halfway), 0.0), 120.0) * (1.0 - land) * 0.25;
  vec3 lit = color * (0.08 + 1.05 * max(light, 0.0)) + glint;
  // Their towns glow on the dark side.
  float towns = land * smoothstep(0.62, 0.78, fbm(p * 26.0)) * (1.0 - smoothstep(0.6, 0.75, lat));
  vec3 night = color * 0.05 + vec3(1.0, 0.75, 0.35) * towns * 0.9;
  vec3 result = mix(night, lit, day);
  // A blue rim of air.
  float rim = pow(1.0 - max(dot(vNormal, vView), 0.0), 3.0);
  result += vec3(0.3, 0.6, 1.0) * rim * 0.6 * (0.2 + 0.8 * smoothstep(-0.3, 0.4, light));
  gl_FragColor = vec4(result, 1.0);
}`;

const CLOUDS_FRAGMENT = /* glsl */ `
uniform vec3 uSun;
uniform float uTime;
varying vec3 vSpot;
varying vec3 vNormal;
varying vec3 vView;
${NOISE}
void main() {
  vec3 p = normalize(vSpot);
  float c = smoothstep(0.58, 0.74, fbm(p * 7.0 + vec3(uTime * 0.01, 0.0, 0.0))) * smoothstep(0.3, 0.6, fbm(p * 2.0 + 3.0));
  float light = smoothstep(-0.15, 0.3, dot(vNormal, normalize(uSun)));
  gl_FragColor = vec4(vec3(1.0) * (0.06 + 0.94 * light), c * 0.75);
}`;

const AIR_FRAGMENT = /* glsl */ `
uniform vec3 uSun;
varying vec3 vNormal;
varying vec3 vView;
void main() {
  float edge = 1.0 - abs(dot(vNormal, vView));
  float glow = pow(edge, 2.5);
  float lit = 0.3 + 0.7 * smoothstep(-0.4, 0.5, dot(vNormal, normalize(uSun)));
  gl_FragColor = vec4(vec3(0.35, 0.65, 1.0) * glow * lit, 1.0);
}`;

/** The opening picture: the player's saucer high above the Earth, among the stars. Only for looks. */
export function createIntroView() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(INTRO.space);
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 2000);
  const sun = new THREE.Vector3(...INTRO.sunFrom).normalize();
  const { radius, center } = INTRO.earth;

  const sunUniform = { value: sun };
  const earth = new THREE.Mesh(
    new THREE.SphereGeometry(radius, 128, 64),
    new THREE.ShaderMaterial({ uniforms: { uSun: sunUniform, uRadius: { value: radius } }, vertexShader: SURFACE_VERTEX, fragmentShader: EARTH_FRAGMENT }),
  );
  const time = { value: 0 };
  const clouds = new THREE.Mesh(
    new THREE.SphereGeometry(radius * 1.006, 96, 48),
    new THREE.ShaderMaterial({ uniforms: { uSun: sunUniform, uTime: time }, vertexShader: SURFACE_VERTEX, fragmentShader: CLOUDS_FRAGMENT, transparent: true, depthWrite: false }),
  );
  const air = new THREE.Mesh(
    new THREE.SphereGeometry(radius * 1.05, 96, 48),
    new THREE.ShaderMaterial({ uniforms: { uSun: sunUniform }, vertexShader: SURFACE_VERTEX, fragmentShader: AIR_FRAGMENT, side: THREE.BackSide, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }),
  );
  const globe = new THREE.Group();
  globe.add(earth, clouds);
  globe.rotation.set(INTRO.earth.lean, 0, INTRO.earth.tilt);
  globe.position.set(...center);
  air.position.set(...center);
  scene.add(globe, air);

  // Stars, a few brighter than the rest.
  const rng = createRng(INTRO.starSeed);
  const spots: number[] = [];
  const shades: number[] = [];
  for (let i = 0; i < INTRO.stars; i++) {
    const v = new THREE.Vector3(rng.next() * 2 - 1, rng.next() * 2 - 1, rng.next() * 2 - 1).normalize().multiplyScalar(900);
    spots.push(v.x, v.y, v.z);
    const b = 0.35 + 0.65 * rng.next() ** 3;
    shades.push(b, b, b * (0.9 + rng.next() * 0.2));
  }
  const starGeometry = new THREE.BufferGeometry();
  starGeometry.setAttribute('position', new THREE.Float32BufferAttribute(spots, 3));
  starGeometry.setAttribute('color', new THREE.Float32BufferAttribute(shades, 3));
  scene.add(new THREE.Points(starGeometry, new THREE.PointsMaterial({ size: 2, sizeAttenuation: false, vertexColors: true })));

  const saucer = createSaucer();
  saucer.ship.rotation.x = 0.18;
  scene.add(saucer.ship);
  const sunLight = new THREE.DirectionalLight(0xfff2dc, 2.2);
  sunLight.position.copy(sun).multiplyScalar(50);
  // Earthlight from below, blue.
  const earthLight = new THREE.DirectionalLight(0x6fa8ff, 0.7);
  earthLight.position.set(0, -1, 0.3);
  scene.add(sunLight, earthLight, new THREE.AmbientLight(0x404a70, 0.9));

  let t = 0;
  // The dive ends in a flash of evening light, which the night's own arrival takes over from.
  const flash = new THREE.Mesh(
    new THREE.PlaneGeometry(4, 4),
    new THREE.MeshBasicMaterial({ color: INTRO.dive.flash, transparent: true, opacity: 0, depthTest: false, depthWrite: false }),
  );
  flash.position.z = -0.5;
  flash.renderOrder = 10;
  camera.add(flash);
  scene.add(camera);

  // Where the dive meets the ground: the point of the Earth that faces the camera.
  const from = new THREE.Vector3(...INTRO.camera.from);
  const at = new THREE.Vector3(...INTRO.camera.at);
  const middle = new THREE.Vector3(...center);
  const landing = from.clone().sub(middle).normalize().multiplyScalar(radius).add(middle);
  const start = new THREE.Vector3();
  const look = new THREE.Vector3();
  const eye = new THREE.Vector3();
  const chaseEye = new THREE.Vector3();
  const behind = new THREE.Vector3(...INTRO.dive.behind);
  /** Seconds since Descend was pressed, or null before. */
  let dive: number | null = null;

  let width = 1;
  let height = 1;
  return {
    scene,
    camera,
    /** Sends the saucer down to the Earth. */
    descend(): void {
      if (dive !== null) return;
      dive = 0;
      start.copy(saucer.ship.position);
    },
    /** True once the dive is over. */
    get landed(): boolean {
      return dive !== null && dive >= INTRO.dive.sec;
    },
    update(dt: number): void {
      t += dt;
      time.value = t;
      globe.rotation.y = t * INTRO.earth.spin;
      const { bob, sway } = INTRO.ship;
      const wide = width / height > 1.1;
      // On a wide screen the words sit to the right and the ship to the left; on a tall one, the words below.
      let shift = wide ? INTRO.camera.wideShift : 0;
      let lift = wide ? 0 : INTRO.camera.tallLift;
      if (dive === null) {
        saucer.ship.position.set(Math.sin(t * 0.37) * sway, Math.sin(t * 0.9) * bob, 0);
        saucer.ship.rotation.set(0.18, t * 0.25, Math.sin(t * 0.6) * 0.05);
        camera.position.copy(from);
        camera.lookAt(at);
      } else {
        dive += dt;
        const s = Math.min(1, dive / INTRO.dive.sec);
        // The words are gone, so the picture comes back to the middle.
        const settle = 1 - Math.min(1, s / 0.3) ** 2;
        shift *= settle;
        lift *= settle;
        // Slow at first, then faster and faster.
        const fall = s ** 2.4;
        saucer.ship.position.lerpVectors(start, landing, fall);
        saucer.ship.rotation.set(0.18 + 0.5 * Math.min(1, s * 2), t * 0.25 + dive * dive * 3, 0);
        // The camera chases the saucer from above and behind, so it stays in the picture while the Earth grows.
        const ship = saucer.ship.position;
        const chase = Math.min(1, s / 0.4) ** 2;
        eye.lerpVectors(from, chaseEye.copy(ship).add(behind), chase);
        look.lerpVectors(at, ship, Math.min(1, s / 0.25));
        camera.position.copy(eye);
        camera.lookAt(look);
        const fade = Math.max(0, (s - INTRO.dive.fadeFrom) / (1 - INTRO.dive.fadeFrom));
        (flash.material as THREE.MeshBasicMaterial).opacity = fade;
      }
      saucer.update(t);
      camera.setViewOffset(width, height, shift * width, lift * height, width, height);
    },
    resize(w: number, h: number): void {
      width = Math.max(1, w);
      height = Math.max(1, h);
      camera.aspect = width / height;
      // A tall screen needs a wider view to keep the ship and the curve of the Earth in the picture.
      camera.fov = width / height < 1 ? INTRO.camera.tallFov : INTRO.camera.fov;
      camera.updateProjectionMatrix();
    },
    dispose(): void {
      disposeTree(scene);
    },
  };
}
