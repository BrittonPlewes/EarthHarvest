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

/** The spot on the ground below the ship. Trees between it and the camera turn see-through there. */
export const beamSpot = { value: new THREE.Vector3() };

const SEE_THROUGH = /* glsl */ `
  vec3 from = uSpot + vec3(0.0, HOLE_LIFT, 0.0);
  vec3 fromSpot = vPlace - from;
  vec3 sight = normalize(cameraPosition - from);
  float ahead = dot(fromSpot, sight);
  float open = (1.0 - smoothstep(HOLE_INNER, HOLE_OUTER, length(fromSpot - sight * ahead))) * smoothstep(0.5, 1.5, ahead + HOLE_LIFT * 0.3);
  // A fine pattern of holes, because really blending would need the trees sorted.
  if (open * 0.8 > fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715))))) discard;`;

/** Size of the hole: around the spot below the ship for trees, and wider and higher for buildings, to show the ship as well. */
const HOLES = { narrow: { lift: 0, inner: 3.2, outer: 5 }, wide: { lift: 7, inner: 7, outer: 9.5 } } as const;

/** For everything that people made, and the people themselves. Needs the `aLook` that `painted` adds. */
export function modelMaterial({ seeThrough = false, wide = false } = {}): THREE.MeshLambertMaterial {
  const material = new THREE.MeshLambertMaterial({ vertexColors: true });
  material.onBeforeCompile = (shader) => {
    if (seeThrough) {
      const hole = HOLES[wide ? 'wide' : 'narrow'];
      shader.defines = { ...shader.defines, HOLE_LIFT: hole.lift.toFixed(1), HOLE_INNER: hole.inner.toFixed(1), HOLE_OUTER: hole.outer.toFixed(1) };
      shader.uniforms['uSpot'] = beamSpot;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vPlace;')
        .replace('#include <project_vertex>', '#include <project_vertex>\nvPlace = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vPlace;\nuniform vec3 uSpot;')
        .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n{${SEE_THROUGH}}`);
    }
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
  material.customProgramCacheKey = () => (seeThrough ? `model-see-through-${wide}` : 'model');
  return material;
}
