import * as THREE from 'three';
import { ROW_SPACING } from '../config/countryside';
import { getGrassTexture, getTextures } from './textures';

/** Colors of the land, shared so that rock, rubble and sand blend into each other. */
export const LAND = { sand: 0xd6a064, redSand: 0xc07a48, paleSand: 0xe5bd86, dirt: 0xb98a5e, mud: 0xc99a6c, rubble: 0xb06a45, grass: 0x7d9f48, lushGrass: 0x588639, dryGrass: 0xb3a65a, earth: 0x977a58, soil: 0x6d4c36 } as const;

const VERTEX = /* glsl */ `
  vec4 landPosition = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    landPosition = instanceMatrix * landPosition;
  #endif
  vLand = (modelMatrix * landPosition).xyz;`;

/** Tools for all surfaces. A sample holds a slope (xy) and how light the spot is (w, 1 = unchanged). */
const COMMON = /* glsl */ `
  varying vec3 vLand;
  uniform sampler2D uSand;
  uniform sampler2D uGravel;
  uniform sampler2D uMudMap;
  uniform sampler2D uRock;
  uniform sampler2D uStrata;
  vec3 surface(sampler2D map, vec2 uv) {
    vec4 s = texture2D(map, uv);
    return vec3((s.xy - 0.5) * 2.0, s.w * 2.0);
  }
  // Tilts the surface by a slope in world directions.
  vec3 tilt(vec3 n, vec3 slope) {
    return normalize(n + (viewMatrix * vec4(slope, 0.0)).xyz);
  }`;

interface SurfaceShader {
  /** Extra numbers per corner, such as how much gravel there is. */
  attributes: string[];
  declare?: string;
  /** Runs once the normal is known. Changes `diffuseColor` and `normal`. */
  body: string;
  /** More values for the shader. Worked out when it is first used. */
  uniforms?: () => Record<string, THREE.IUniform>;
}

function surfaceMaterial(key: string, { attributes, declare = '', body, uniforms }: SurfaceShader): THREE.MeshLambertMaterial {
  const material = new THREE.MeshLambertMaterial({ vertexColors: true });
  material.onBeforeCompile = (shader) => {
    const t = getTextures();
    Object.assign(shader.uniforms, {
      uSand: { value: t.sand },
      uGravel: { value: t.gravel },
      uMudMap: { value: t.mud },
      uRock: { value: t.rock },
      uStrata: { value: t.strata },
      uRubble: { value: new THREE.Color(LAND.rubble) },
      uSandColor: { value: new THREE.Color(LAND.sand) },
      uMud: { value: new THREE.Color(LAND.mud) },
      uDirt: { value: new THREE.Color(LAND.dirt) },
      ...uniforms?.(),
    });
    const name = (a: string): string => `v${a.slice(1)}`;
    const ins = attributes.map((a) => `attribute float ${a}; varying float ${name(a)};`).join('\n');
    const pass = attributes.map((a) => `${name(a)} = ${a};`).join('\n');
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vLand;\n${ins}`)
      .replace('#include <project_vertex>', `#include <project_vertex>\n${VERTEX}\n${pass}`);
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>\n${COMMON}\nuniform vec3 uRubble, uSandColor, uMud, uDirt;\n${attributes.map((a) => `varying float ${name(a)};`).join('\n')}\n${declare}`,
      )
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n{${body}}`);
  };
  material.customProgramCacheKey = () => key;
  return material;
}

/** Sand, with gravel where `aGravel` says and dried mud where `aMud` says. */
export const groundMaterial = (): THREE.MeshLambertMaterial =>
  surfaceMaterial('ground', {
    attributes: ['aGravel', 'aMud'],
    body: /* glsl */ `
      vec2 p = vLand.xz;
      // The same texture again, larger and turned, hides that it repeats.
      vec3 broad = surface(uSand, vec2(p.x * 0.8 - p.y * 0.6, p.x * 0.6 + p.y * 0.8) / 43.0);
      vec3 near = surface(uSand, p / 10.0);
      vec3 stones = surface(uGravel, p / 8.0);
      vec3 cracks = surface(uMudMap, p / 13.0);
      // Uneven edges: patches end where the stones do.
      float gravel = smoothstep(0.35, 0.65, vGravel + (broad.z - 1.0) * 0.7 + (stones.z - 1.0) * 0.5);
      float mud = smoothstep(0.4, 0.6, vMud + (broad.z - 1.0) * 0.6) * (1.0 - gravel);
      vec3 mixed = mix(mix(near, stones, gravel), cracks, mud);
      vec3 tone = mix(mix(diffuseColor.rgb, diffuseColor.rgb * uDirt / uSandColor, gravel), uMud, mud * 0.7);
      diffuseColor.rgb = tone * mixed.z * mix(1.0, broad.z, 0.7);
      normal = tilt(normal, vec3(mixed.x, 0.0, mixed.y) * 0.75);`,
  });

/** Grass, with the tracks and plowed fields of a land map, and packed dirt where `aGravel` says. Owns the map. */
export function meadowMaterial(map: THREE.Texture, extent: number): THREE.MeshLambertMaterial {
  const material = surfaceMaterial('meadow', {
    attributes: ['aGravel'],
    uniforms: () => ({
      uGrass: { value: getGrassTexture() },
      uMap: { value: map },
      uExtent: { value: extent },
      uRow: { value: (Math.PI * 2) / ROW_SPACING },
      uEarth: { value: new THREE.Color(LAND.earth) },
      uSoil: { value: new THREE.Color(LAND.soil) },
    }),
    declare: 'uniform sampler2D uGrass, uMap;\nuniform float uExtent, uRow;\nuniform vec3 uEarth, uSoil;',
    body: /* glsl */ `
      vec2 p = vLand.xz;
      // The same texture again, larger and turned, hides that it repeats.
      vec3 broad = surface(uGrass, vec2(p.x * 0.8 - p.y * 0.6, p.x * 0.6 + p.y * 0.8) / 47.0);
      vec3 near = surface(uGrass, p / 7.0);
      vec3 stones = surface(uGravel, p / 8.0);
      vec3 grain = surface(uMudMap, p / 5.0);
      vec4 land = texture2D(uMap, p / (2.0 * uExtent) + 0.5);
      // Uneven edges, where grass creeps in.
      float ragged = (near.z - 1.0) * 0.5 + (broad.z - 1.0) * 0.5;
      float dirt = smoothstep(0.3, 0.7, max(land.r, vGravel) - ragged);
      float soil = smoothstep(0.35, 0.65, land.g - ragged * 0.5);
      // Furrows between the rows of crops.
      float angle = land.a * 3.14159265;
      vec2 across = vec2(cos(angle), -sin(angle));
      float row = dot(p, across) * uRow;
      vec3 tone = diffuseColor.rgb * near.z * mix(1.0, broad.z, 0.8);
      vec2 slope = near.xy * 0.8;
      tone = mix(tone, uEarth * stones.z * mix(1.0, broad.z, 0.5), dirt);
      slope = mix(slope, stones.xy * 0.7, dirt);
      tone = mix(tone, uSoil * mix(1.0, grain.z, 0.5) * (1.0 + 0.22 * cos(row)), soil);
      slope = mix(slope, across * sin(row) * 0.5 + grain.xy * 0.4, soil);
      diffuseColor.rgb = tone;
      normal = tilt(normal, vec3(slope.x, 0.0, slope.y));`,
  });
  material.addEventListener('dispose', () => map.dispose());
  return material;
}

/** Layered cliffs. `aScree` goes from 0 on bare rock to 1 at the foot of a slope of rubble. */
export const rockMaterial = (): THREE.MeshLambertMaterial =>
  surfaceMaterial('rock', {
    attributes: ['aScree'],
    body: /* glsl */ `
      vec3 facing = inverseTransformDirection(normal, viewMatrix);
      vec3 w = pow(abs(facing), vec3(3.0));
      w /= w.x + w.y + w.z;
      vec3 sx = surface(uRock, vLand.zy / 9.0);
      vec3 sz = surface(uRock, vLand.xy / 9.0);
      vec3 stones = surface(uGravel, vLand.xz / 8.0);
      vec3 dust = surface(uSand, vLand.xz / 10.0);
      vec3 slope = vec3(sz.x * w.z, sx.y * w.x + sz.y * w.z, sx.x * w.x);
      float light = sx.z * w.x + sz.z * w.z + dust.z * w.y;

      float wobble = texture2D(uSand, vLand.xz / 70.0).w - 0.5;
      vec3 layers = texture2D(uStrata, vec2(0.5, (vLand.y + wobble * 2.6) / 48.0)).rgb;
      // Dark streaks where water runs down.
      float streak = texture2D(uRock, vec2((vLand.x + vLand.z) / 17.0, vLand.y / 130.0)).w;
      layers *= mix(0.72, 1.08, smoothstep(0.3, 0.55, streak));

      float flatTop = smoothstep(0.75, 0.93, facing.y) * (1.0 - step(0.01, vScree));
      float rubble = smoothstep(0.02, 0.3, vScree + (stones.z - 1.0) * 0.15);
      vec3 loose = mix(uRubble, uSandColor, smoothstep(0.35, 1.0, vScree)) * stones.z;
      vec3 tone = mix(layers * light, uSandColor * 1.06 * dust.z * mix(1.0, stones.z, 0.3), flatTop);
      diffuseColor.rgb *= mix(tone, loose, rubble);
      vec3 loosened = vec3(stones.x, 0.0, stones.y);
      normal = tilt(normal, mix(slope * 0.9, loosened * 0.8, max(rubble, flatTop * 0.35)));`,
  });

/** Worn asphalt and paint, with sand blown over it. `aEdge` is 1 at the sides of the road. */
export const roadMaterial = (): THREE.MeshLambertMaterial =>
  surfaceMaterial('road', {
    attributes: ['aEdge'],
    body: /* glsl */ `
      vec3 grain = surface(uGravel, vLand.xz / 3.0);
      vec3 wear = surface(uMudMap, vLand.xz / 15.0);
      float drift = texture2D(uSand, vLand.xz / 23.0).w;
      diffuseColor.rgb *= mix(1.0, grain.z, 0.45) * mix(1.0, wear.z, 0.4);
      float dust = smoothstep(0.6, 0.85, drift * 0.8 + pow(vEdge, 4.0) * 0.36);
      diffuseColor.rgb = mix(diffuseColor.rgb, uSandColor * 0.85, dust * 0.85);
      normal = tilt(normal, vec3(grain.x, 0.0, grain.y) * 0.25);`,
  });

/** Gives every corner of a shape the same value for a surface's extra number. */
export function withValue(geometry: THREE.BufferGeometry, name: string, value: number): THREE.BufferGeometry {
  const values = new Float32Array(geometry.getAttribute('position').count).fill(value);
  return geometry.setAttribute(name, new THREE.BufferAttribute(values, 1));
}
