import * as THREE from 'three';
import { LAMP_IN_DAYLIGHT, lightOf } from '../config/lights';
import { lerp } from '../core/math';
import type { Structure } from '../entities/structure';
import { lightBeams } from './lightBeams';

const BEAM_STRENGTH = 0.34;
/** How far the light source is in front of the post, under the lamp's arms. */
const ARM = 0.95;
/** Width of the visible cone of light, compared to its height. */
const SPREAD = 0.75;

/** Lamps that really light up what is around them. A wrecked one goes dark. */
export function createLampsView(scene: THREE.Object3D, structures: readonly Structure[]) {
  const lamps = structures.flatMap((structure) => {
    const source = lightOf(structure.item.kind);
    const def = source?.lamp;
    if (!def) return [];
    // The number of lights never changes, because that would make the browser rebuild every material.
    const light = new THREE.PointLight(def.color, 0, source.reach, 2);
    const { pos, item } = structure;
    light.position.set(pos.x + Math.sin(item.yaw) * ARM, pos.y + def.height, pos.z + Math.cos(item.yaw) * ARM);
    scene.add(light);
    return [{ structure, def, light }];
  });
  const beams = lightBeams(0xffd58a, BEAM_STRENGTH, lamps.length);
  scene.add(beams);
  const down = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, -1, 0));
  const size = new THREE.Vector3();
  const matrix = new THREE.Matrix4();

  return {
    /** `daylight` runs from 0 in the dark to 1 in full light. */
    update(daylight: number): void {
      const shine = lerp(1, LAMP_IN_DAYLIGHT, daylight);
      beams.count = 0;
      for (const { structure, def, light } of lamps) {
        light.intensity = structure.wrecked ? 0 : def.power * shine;
        if (structure.wrecked) continue;
        size.set(def.height * SPREAD, def.height * SPREAD, def.height * 1.15);
        beams.setMatrixAt(beams.count++, matrix.compose(light.position, down, size));
      }
      beams.material.uniforms.strength!.value = BEAM_STRENGTH * shine;
      beams.instanceMatrix.needsUpdate = true;
    },
  };
}
