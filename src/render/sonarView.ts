import * as THREE from 'three';
import type { GameSim } from '../core/sim';
import { SONAR } from '../config/view';

const VERTEX = /* glsl */ `
varying vec2 vSpot;
void main() {
  vSpot = position.xy;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

// Rings that leave the mothership one after another, each a bright front with a fading wake behind it.
const FRAGMENT = /* glsl */ `
uniform float uTime;
uniform float uStrength;
uniform vec3 uColor;
uniform float uSpeed;
uniform float uPeriod;
uniform float uReach;
uniform float uWidth;
uniform float uWake;
varying vec2 vSpot;
void main() {
  float d = length(vSpot);
  float front = mod(uTime, uPeriod) * uSpeed;
  float behind = front - d;
  if (behind < -uWidth || d > uReach) discard;
  float edge = 1.0 - smoothstep(0.0, uWidth, abs(behind));
  float wake = behind > 0.0 ? exp(-behind / uWake) * 0.35 : 0.0;
  float echo = 1.0 - smoothstep(0.0, uWidth * 0.6, abs(behind - uWidth * 4.0));
  float fade = 1.0 - smoothstep(uReach * 0.55, uReach, front);
  float a = (edge + wake + echo * 0.45) * fade * uStrength;
  if (a < 0.004) discard;
  gl_FragColor = vec4(uColor * a, 1.0);
}`;

/** Until the mothership is found, it sends out pulses like sonar. They pass the ship and show which way it is. */
export function createSonarView(scene: THREE.Object3D, sim: GameSim) {
  const exit = sim.layout.journey?.exit;
  const { x, z } = sim.level.mothership;
  const uniforms = {
    uTime: { value: 0 },
    uStrength: { value: 0 },
    uColor: { value: new THREE.Color(SONAR.color) },
    uSpeed: { value: SONAR.speed },
    uPeriod: { value: SONAR.periodSec },
    uReach: { value: SONAR.reach },
    uWidth: { value: SONAR.width },
    uWake: { value: SONAR.wake },
  };
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(SONAR.reach * 2, SONAR.reach * 2),
    new THREE.ShaderMaterial({
      uniforms,
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    }),
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(x, 0, z);
  mesh.renderOrder = 2;
  mesh.frustumCulled = false;
  scene.add(mesh);
  let shown = 0;
  let moved = false;
  let started = 0;
  return {
    /** `hint` is how much of it shows, from 0 to 1. The pulses sit just under the ship, so they pass it. */
    update(sim: GameSim, shipY: number, time: number, dt: number, hint: number): void {
      // Once the mothership has gone, the next one calls from beyond the end of the road.
      if (sim.departed && exit && !moved) {
        moved = true;
        shown = 0;
        started = time;
        mesh.position.set(exit.x + exit.dir.x * SONAR.beyond, 0, exit.z + exit.dir.z * SONAR.beyond);
      }
      const target = sim.briefed && !moved ? 0 : hint;
      shown += (target - shown) * Math.min(1, dt * 2);
      mesh.visible = shown > 0.01;
      if (!mesh.visible) return;
      mesh.position.y = shipY - SONAR.below;
      uniforms.uTime.value = time - started;
      uniforms.uStrength.value = shown * SONAR.strength;
    },
  };
}
