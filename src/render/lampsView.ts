import * as THREE from 'three';
import { FIRE_LAMP, LAMP_IN_DAYLIGHT, lightOf } from '../config/lights';
import { VIEW } from '../config/view';
import { clamp01, dist2d, lerp, type Vec2 } from '../core/math';
import type { Puddle, Structure } from '../entities/structure';
import { isTouchDevice } from './device';
import { lightBeams } from './lightBeams';

const BEAM_STRENGTH = 0.34;
/** How far the light source is in front of the post, under the lamp's arms. */
const ARM = 0.95;
/** Width of the visible cone of light, compared to its height. */
const SPREAD = 0.75;
/** Real lights are costly, so only this many lamps get one: those closest to the ship. */
const MAX_LIGHTS = isTouchDevice ? VIEW.maxLamps.touch : VIEW.maxLamps.desktop;
/** A lamp fades over this distance as another one takes over its light. */
const HANDOVER = 12;

/** Lamps that really light up what is around them. A wrecked one goes dark. */
export function createLampsView(scene: THREE.Object3D, structures: readonly Structure[]) {
  const lamps = structures.flatMap((structure) => {
    const source = lightOf(structure.item.kind);
    const def = source?.lamp;
    if (!def) return [];
    const { pos, item } = structure;
    const at = new THREE.Vector3(pos.x + Math.sin(item.yaw) * ARM, pos.y + def.height, pos.z + Math.cos(item.yaw) * ARM);
    return [{ structure, def, reach: source.reach, at, distance: 0 }];
  });
  // Their number never changes, because that would make the browser rebuild every material.
  const lights = lamps.slice(0, MAX_LIGHTS).map(() => {
    const light = new THREE.PointLight(0xffffff, 0, 1, 2);
    scene.add(light);
    return light;
  });
  const beams = lightBeams(0xffd58a, BEAM_STRENGTH, lamps.length);
  scene.add(beams);
  const down = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, -1, 0));
  const size = new THREE.Vector3();
  const matrix = new THREE.Matrix4();

  return {
    /** `daylight` runs from 0 in the dark to 1 in full light. */
    update(daylight: number, ship: Vec2, puddles: readonly Puddle[], time: number): void {
      const shine = lerp(1, LAMP_IN_DAYLIGHT, daylight);
      beams.count = 0;
      for (const { structure, def, at } of lamps) {
        if (structure.wrecked || def.cone === false) continue;
        size.set(def.height * SPREAD, def.height * SPREAD, def.height * 1.15);
        beams.setMatrixAt(beams.count++, matrix.compose(at, down, size));
      }
      beams.material.uniforms.strength!.value = BEAM_STRENGTH * shine;
      beams.instanceMatrix.needsUpdate = true;

      for (const l of lamps) l.distance = l.structure.wrecked ? Infinity : dist2d(l.at, ship);
      // Fires borrow a light from the lamps while they burn.
      const fires = puddles.filter((p) => p.kind === 'fire').map((p) => ({
        def: { ...FIRE_LAMP, power: FIRE_LAMP.power * clamp01((p.lifeSec - p.ageSec) / 3) * (1 + 0.14 * Math.sin(time * 12) + 0.08 * Math.sin(time * 19)) },
        reach: FIRE_LAMP.reach,
        at: new THREE.Vector3(p.pos.x, p.pos.y + FIRE_LAMP.height, p.pos.z),
        distance: dist2d(p.pos, ship),
      }));
      const sources = [...lamps, ...fires].sort((a, b) => a.distance - b.distance);
      const next = sources[lights.length]?.distance ?? Infinity;
      lights.forEach((light, i) => {
        const { def, at, reach, distance } = sources[i]!;
        light.intensity = distance === Infinity ? 0 : def.power * shine * clamp01((next - distance) / HANDOVER);
        light.color.set(def.color);
        light.distance = reach;
        light.position.copy(at);
      });
    },
  };
}
