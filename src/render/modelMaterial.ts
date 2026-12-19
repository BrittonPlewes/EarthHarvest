import * as THREE from 'three';
import { LAND } from './surfaces';
import { getTextures } from './textures';

/**
 * What a part is made of. `gloss` mirrors the sky and the sun, `glow` shines by itself.
 * Kept per corner, so a whole car with paint, glass and lights is still one draw call.
 */
export interface Finish {
  gloss: number;
  glow: number;
}
export const MATTE: Finish = { gloss: 0, glow: 0 };
export const SATIN: Finish = { gloss: 0.25, glow: 0 };
export const PAINT: Finish = { gloss: 0.5, glow: 0 };
export const GLASS: Finish = { gloss: 1, glow: 0 };
export const CHROME: Finish = { gloss: 1.2, glow: 0 };
export const LIT: Finish = { gloss: 0, glow: 0.75 };
export const NEON: Finish = { gloss: 0, glow: 1.2 };

/** For everything that people made, and the people themselves. Needs the `aLook` that `painted` adds. */
export function modelMaterial(): THREE.MeshLambertMaterial {
  const material = new THREE.MeshLambertMaterial({ vertexColors: true });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uGrain: { value: getTextures().sand }, uDust: { value: new THREE.Color(LAND.dirt) } });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aLook;\nvarying vec3 vLook;\nvarying vec3 vOwn;')
      // The object's own position, so the wear stays put when it moves.
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLook = aLook;\nvOwn = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vLook;\nvarying vec3 vOwn;\nuniform sampler2D uGrain;\nuniform vec3 uDust;')
      .replace(
        '#include <color_fragment>',
        /* glsl */ `#include <color_fragment>
        float grain = texture2D(uGrain, vOwn.xz / 7.0 + vOwn.y * vec2(0.13, 0.09)).w - 0.5;
        diffuseColor.rgb *= 1.0 + grain * 0.35 * (1.0 - min(vLook.x, 1.0));
        // Dust thrown up from the ground.
        float dust = clamp(vLook.z + grain * 0.5, 0.0, 1.0) * step(0.001, vLook.z);
        diffuseColor.rgb = mix(diffuseColor.rgb, uDust, dust * 0.6);`,
      )
      .replace(
        '#include <opaque_fragment>',
        /* glsl */ `{
          vec3 toEye = normalize(vViewPosition);
          vec3 mirrored = reflect(-toEye, normal);
          float shine = vLook.x * (1.0 - dust);
          float edge = pow(1.0 - max(dot(normal, toEye), 0.0), 3.0);
          #if NUM_HEMI_LIGHTS > 0
            float skyward = smoothstep(-0.1, 0.7, inverseTransformDirection(mirrored, viewMatrix).y);
            vec3 sky = hemisphereLights[0].skyColor;
            // Paler than the light itself, or everything shiny turns blue at night.
            sky = mix(sky, vec3(dot(sky, vec3(0.3, 0.5, 0.2))), 0.65);
            outgoingLight += sky * shine * skyward * (0.05 + 0.35 * edge);
          #endif
          #if NUM_DIR_LIGHTS > 0
            float glint = pow(max(dot(mirrored, directionalLights[0].direction), 0.0), 36.0);
            outgoingLight += directionalLights[0].color * glint * shine * 0.22;
          #endif
          outgoingLight += diffuseColor.rgb * vLook.y;
        }
        #include <opaque_fragment>`,
      );
  };
  material.customProgramCacheKey = () => 'model';
  return material;
}
