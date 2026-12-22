import * as THREE from 'three';
import { createRng } from '../core/rng';
import { isTouchDevice } from './device';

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

export const SURFACE_VERTEX = /* glsl */ `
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

export const EARTH_FRAGMENT = /* glsl */ `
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

export const CLOUDS_FRAGMENT = /* glsl */ `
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

export const AIR_FRAGMENT = /* glsl */ `
uniform vec3 uSun;
varying vec3 vNormal;
varying vec3 vView;
void main() {
  float edge = 1.0 - abs(dot(vNormal, vView));
  float glow = pow(edge, 2.5);
  float lit = 0.3 + 0.7 * smoothstep(-0.4, 0.5, dot(vNormal, normalize(uSun)));
  gl_FragColor = vec4(vec3(0.35, 0.65, 1.0) * glow * lit, 1.0);
}`;

/** Stars all around, a few brighter than the rest. */
export function createStars(count: number, distance: number, seed: number): THREE.Points {
  const rng = createRng(seed);
  const spots: number[] = [];
  const shades: number[] = [];
  for (let i = 0; i < count; i++) {
    const v = new THREE.Vector3(rng.next() * 2 - 1, rng.next() * 2 - 1, rng.next() * 2 - 1).normalize().multiplyScalar(distance);
    spots.push(v.x, v.y, v.z);
    const b = 0.35 + 0.65 * rng.next() ** 3;
    shades.push(b, b, b * (0.9 + rng.next() * 0.2));
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(spots, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(shades, 3));
  return new THREE.Points(geometry, new THREE.PointsMaterial({ size: 2, sizeAttenuation: false, vertexColors: true, fog: false }));
}

/** The whole Earth on one map: its colors with clouds over them, and how bright the towns glow at night in alpha. */
const MAP_FRAGMENT = /* glsl */ `
varying vec2 vUv;
${NOISE}
void main() {
  // The same way around as the texture coordinates of a sphere.
  float phi = vUv.x * 6.2831853, theta = (1.0 - vUv.y) * 3.14159265;
  vec3 p = vec3(-cos(phi) * sin(theta), cos(theta), sin(phi) * sin(theta));
  float h = fbm(p * 2.2 + 4.0) + 0.18 * fbm(p * 9.0) + 0.05 * (fbm(p * 40.0) - 0.5);
  float land = smoothstep(0.56, 0.575, h);
  float lat = abs(p.y);
  vec3 sea = mix(vec3(0.04, 0.16, 0.38), vec3(0.09, 0.36, 0.6), smoothstep(0.42, 0.57, h));
  vec3 ground = mix(vec3(0.22, 0.45, 0.2), vec3(0.62, 0.52, 0.32), smoothstep(0.45, 0.75, fbm(p * 5.0 + 9.0)) * (1.0 - smoothstep(0.55, 0.8, lat)));
  ground *= 0.75 + 0.5 * fbm(p * 30.0);
  vec3 color = mix(sea, ground, land);
  color = mix(color, vec3(0.92, 0.95, 1.0), smoothstep(0.93, 0.95, lat + 0.05 * fbm(p * 8.0)));
  // Clouds in streaks and swirls: the noise is bent by more noise.
  vec3 bent = p + 0.16 * vec3(fbm(p * 4.0), fbm(p * 4.0 + 7.0), fbm(p * 4.0 + 13.0));
  float cloud = smoothstep(0.5, 0.74, fbm(bent * vec3(8.0, 13.0, 8.0))) * smoothstep(0.34, 0.6, fbm(p * 2.4 + 3.0));
  color = mix(color, vec3(0.96, 0.98, 1.0), cloud * 0.85);
  float towns = land * smoothstep(0.6, 0.78, fbm(p * 26.0)) * smoothstep(0.4, 0.62, fbm(p * 110.0)) * (1.0 - smoothstep(0.6, 0.75, lat)) * (1.0 - cloud * 0.7);
  gl_FragColor = vec4(color, towns);
}`;

const GLOBE_FRAGMENT = /* glsl */ `
uniform vec3 uSun;
uniform sampler2D uMap;
varying vec2 vUv;
varying vec3 vNormal;
varying vec3 vView;
void main() {
  vec4 spot = texture2D(uMap, vUv);
  float light = dot(vNormal, uSun);
  vec3 lit = spot.rgb * (0.08 + 1.0 * max(light, 0.0));
  vec3 night = spot.rgb * vec3(0.03, 0.04, 0.07) + vec3(1.0, 0.72, 0.32) * spot.a * 1.3;
  vec3 result = mix(night, lit, smoothstep(-0.1, 0.22, light));
  // A thin orange line where the sun is setting, and a blue rim of air.
  result += vec3(0.5, 0.2, 0.05) * exp(-pow((light - 0.03) * 14.0, 2.0)) * 0.35;
  float rim = pow(1.0 - max(dot(vNormal, vView), 0.0), 3.0);
  result += vec3(0.3, 0.6, 1.0) * rim * 0.7 * (0.15 + 0.85 * smoothstep(-0.3, 0.4, light));
  gl_FragColor = vec4(result, 1.0);
}`;

/** The Earth as a backdrop. Its surface is worked out once and kept in a texture, because there is a lot of noise in it. */
export function createGlobe(gl: THREE.WebGLRenderer, radius: number, sun: THREE.Vector3) {
  const width = isTouchDevice ? 2048 : 4096;
  const map = new THREE.WebGLRenderTarget(width, width / 2, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, wrapS: THREE.RepeatWrapping, anisotropy: 4 });
  const quad = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({ vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: MAP_FRAGMENT, depthTest: false, depthWrite: false }),
  );
  quad.frustumCulled = false;
  const paint = (): void => {
    const before = gl.getRenderTarget();
    gl.setRenderTarget(map);
    gl.render(quad, new THREE.Camera());
    gl.setRenderTarget(before);
  };
  paint();
  quad.geometry.dispose();
  quad.material.dispose();

  const uSun = { value: sun };
  const earth = new THREE.Mesh(
    new THREE.SphereGeometry(radius, 128, 64),
    new THREE.ShaderMaterial({ uniforms: { uSun, uMap: { value: map.texture } }, vertexShader: SURFACE_VERTEX.replace('void main() {', 'varying vec2 vUv; void main() { vUv = uv;'), fragmentShader: GLOBE_FRAGMENT }),
  );
  const air = new THREE.Mesh(
    new THREE.SphereGeometry(radius * 1.05, 96, 48),
    new THREE.ShaderMaterial({ uniforms: { uSun }, vertexShader: SURFACE_VERTEX, fragmentShader: AIR_FRAGMENT, side: THREE.BackSide, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }),
  );
  air.renderOrder = -9;
  const group = new THREE.Group();
  group.add(earth, air);
  return { group, earth, dispose: () => map.dispose() };
}
