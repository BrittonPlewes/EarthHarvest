import * as THREE from 'three';
import { instanced } from './geometry';

/** A beam of light that fades toward its edges and its far end, so it looks like lit-up dust instead of a solid cone. */
const beamMaterial = (color: number, strength: number): THREE.ShaderMaterial =>
  new THREE.ShaderMaterial({
    uniforms: { color: { value: new THREE.Color(color) }, strength: { value: strength } },
    vertexShader: /* glsl */ `
      varying float vAlong;
      varying vec3 vNormal;
      varying vec3 vToEye;
      void main() {
        vAlong = position.z;
        // Instances are stretched, which turns normals the other way.
        mat3 turn = mat3(instanceMatrix);
        vec3 n = normal / vec3(dot(turn[0], turn[0]), dot(turn[1], turn[1]), dot(turn[2], turn[2]));
        vNormal = normalMatrix * (turn * n);
        vec4 seen = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
        vToEye = -seen.xyz;
        gl_Position = projectionMatrix * seen;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 color;
      uniform float strength;
      varying float vAlong;
      varying vec3 vNormal;
      varying vec3 vToEye;
      void main() {
        // Thickest through the middle, nothing left at the outline.
        float middle = abs(dot(normalize(vNormal), normalize(vToEye)));
        float far = 1.0 - vAlong;
        gl_FragColor = vec4(color, strength * middle * middle * (0.25 * far + 0.75 * far * far));
      }`,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

/** Beams one unit long and wide, starting at the origin and opening toward +z. */
export function lightBeams(color: number, strength: number, count: number): THREE.InstancedMesh<THREE.BufferGeometry, THREE.ShaderMaterial> {
  const cone = new THREE.CylinderGeometry(0.06, 1, 1, 28, 1, true).translate(0, -0.5, 0).rotateX(-Math.PI / 2);
  const mesh = instanced(cone, beamMaterial(color, strength), count) as THREE.InstancedMesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  mesh.castShadow = mesh.receiveShadow = false;
  return mesh;
}

/** Round, soft glares that always face the camera, for lights that shine right at it. Each is as wide as its matrix is scaled. */
export function glares(color: number, strength: number, count: number): THREE.InstancedMesh {
  const material = new THREE.ShaderMaterial({
    uniforms: { color: { value: new THREE.Color(color) }, strength: { value: strength } },
    vertexShader: /* glsl */ `
      varying vec2 vAt;
      void main() {
        vAt = position.xy * 2.0;
        vec4 seen = modelViewMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        seen.xy += position.xy * length(instanceMatrix[0].xyz);
        seen.z += 0.6; // in front of whoever holds the light
        gl_Position = projectionMatrix * seen;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 color;
      uniform float strength;
      varying vec2 vAt;
      void main() {
        float near = max(0.0, 1.0 - length(vAt));
        // A white-hot middle in a wide halo, with a faint cross.
        float cross = max(0.0, 1.0 - abs(vAt.x * vAt.y) * 60.0) * near;
        gl_FragColor = vec4(color, strength * (near * near * 0.45 + pow(near, 8.0) * 1.5 + cross * near * 0.35));
      }`,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const mesh = instanced(new THREE.PlaneGeometry(1, 1), material, count);
  mesh.castShadow = mesh.receiveShadow = false;
  return mesh;
}
