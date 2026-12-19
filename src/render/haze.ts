import * as THREE from 'three';

/** The glow seems to come from just above the horizon, whatever the real height of the sun or moon. */
const GLOW_HEIGHT = 0.15;
/** Drawn after the world, and before the markers above people's heads. */
const HAZE_ORDER = 5.5;

/**
 * Light scattered by hazy air: a soft glow over everything seen toward the sun or moon.
 * The camera always looks down, so the sky itself is never in view. A single see-through
 * layer over the picture is enough, and much cheaper on phones than a real bloom effect.
 */
export function createHaze() {
  const uniforms = { toLight: { value: new THREE.Vector3() }, glow: { value: new THREE.Color() } };
  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `
      varying vec3 vRay;
      void main() {
        vec4 far = inverse(projectionMatrix) * vec4(position.xy, 1.0, 1.0);
        vRay = transpose(mat3(viewMatrix)) * (far.xyz / far.w);
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 toLight;
      uniform vec3 glow;
      varying vec3 vRay;
      void main() {
        vec3 ray = normalize(vRay);
        float toward = max(dot(ray, toLight), 0.0);
        // A wide veil, with a brighter heart around the light.
        float amount = 0.5 * toward * toward + 0.9 * pow(toward, 5.0);
        // More air to look through in the distance than close by.
        amount *= smoothstep(-0.95, -0.35, ray.y);
        gl_FragColor = vec4(glow * amount, 1.0);
        #include <colorspace_fragment>
        // A little noise, or the dark parts of the gradient show bands.
        gl_FragColor.rgb += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
      }`,
    // Like laying two slides over each other: brightens without ever burning out.
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcColorFactor,
    transparent: true,
    depthTest: false,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  mesh.frustumCulled = false;
  mesh.renderOrder = HAZE_ORDER;

  return {
    mesh,
    update(azimuth: number, color: THREE.Color, strength: number): void {
      uniforms.toLight.value.set(Math.sin(azimuth), GLOW_HEIGHT, Math.cos(azimuth)).normalize();
      uniforms.glow.value.copy(color).multiplyScalar(strength);
    },
  };
}
