import * as THREE from 'three';
import { getArchetype } from '../config/npcs';
import type { SpeciesId } from '../config/npcs/animals';
import type { Liftable, PersonEntity } from '../entities/liftable';
import type { Terrain } from '../world/terrain';
import { drawn, instanced } from './geometry';
import { interpolate } from './interpolate';
import { modelMaterial } from './modelMaterial';
import { ANIMAL_MODELS, RIDER } from './models/animals';
import type { ViewArea } from './viewArea';

const { sin, cos, abs, max } = Math;
/** Legs swing this fast for each m/s, in animals with legs one meter long. Short legs go faster. */
const STRIDE = 4.2;

/** Draws livestock: a body, a head and legs for each, all instanced. */
export function createAnimalsView(scene: THREE.Object3D, items: readonly Liftable[], terrain: Terrain) {
  const material = modelMaterial();
  const count = new Map<SpeciesId, number>();
  for (const i of items) {
    const species = i.kind === 'person' && getArchetype(i.npc.archetype).species;
    if (species) count.set(species, (count.get(species) ?? 0) + 1);
  }
  // Riders: a shirt in their own color, and the rest, one model for each skin.
  const riders = items.filter((i) => i.kind === 'person' && getArchetype(i.npc.archetype).rider).length;
  const shirts = instanced(RIDER.shirt(), material, riders);
  const rest = RIDER.skins.map((skin) => instanced(RIDER.rest(skin), material, riders));
  if (riders > 0) scene.add(shirts, ...rest);
  const SHIRTS = [0xd8443a, 0x4a7ac8, 0xf2d06b, 0xf4efe6, 0x6fae68];
  const herds = new Map(
    [...count].map(([id, n]) => {
      const model = ANIMAL_MODELS[id];
      const parts = {
        body: instanced(model.body(), material, n),
        head: instanced(model.head(), material, n),
        leg: instanced(model.leg(), material, n * model.hips.length),
      };
      scene.add(...Object.values(parts));
      return [id, { model, parts }] as const;
    }),
  );

  const pos = new THREE.Vector3();
  const rot = new THREE.Quaternion();
  const one = new THREE.Vector3(1, 1, 1);
  const normal = new THREE.Vector3();
  const tilt = new THREE.Quaternion();
  const body = new THREE.Matrix4();
  const part = new THREE.Matrix4();
  const euler = new THREE.Euler();
  const coat = new THREE.Color();
  const SLIMED = new THREE.Color(0xa3bd4a);

  const add = (m: THREE.InstancedMesh, place: THREE.Matrix4): void => {
    m.setMatrixAt(m.count, place);
    m.setColorAt(m.count++, coat);
  };

  const draw = (p: PersonEntity, species: SpeciesId, alpha: number, time: number): void => {
    const { model, parts } = herds.get(species)!;
    const { npc } = p;
    const { look, body: size } = getArchetype(npc.archetype);
    const reach = size!.radius + size!.halfSegment;
    interpolate(p, alpha, pos, rot);
    const onFeet = npc.mode === 'walking';
    const helpless = npc.mode === 'lifted' || npc.mode === 'falling';
    const speed = onFeet ? Math.hypot(npc.wish.x, npc.wish.z) : 0;
    const archetype = getArchetype(npc.archetype);
    const rate = helpless ? 14 : (STRIDE * speed) / size!.radius;
    const phase = time * rate * 0.6 + p.id * 1.7;
    if (onFeet) {
      // Stands level with the slope.
      normal.set(terrain.heightAt(pos.x - reach, pos.z) - terrain.heightAt(pos.x + reach, pos.z), reach * 2, terrain.heightAt(pos.x, pos.z - reach) - terrain.heightAt(pos.x, pos.z + reach));
      rot.premultiply(tilt.setFromUnitVectors(THREE.Object3D.DEFAULT_UP, normal.normalize()));
      pos.y += abs(sin(phase)) * 0.06 * Math.min(1, speed) * size!.radius;
    }
    // A bull bucks and kicks as it goes.
    if (archetype.bucks && onFeet && speed > 0.1) {
      const kick = sin(time * 9 + p.id);
      pos.y += abs(kick) * 0.3;
      rot.multiply(tilt.setFromEuler(euler.set(kick * 0.35, 0, sin(time * 4.5 + p.id) * 0.12)));
    }
    body.compose(pos, rot, one);
    coat.set(look.shirts[p.shirt] ?? 0xffffff);
    if (p.slimed) coat.multiply(SLIMED);
    add(parts.body, body);
    if (archetype.rider && model.saddle) {
      const [sx, sy, sz] = model.saddle;
      // Leans back against a buck, and waves the free arm about.
      const sway = archetype.bucks && speed > 0.1 ? sin(time * 9 + p.id + 0.6) * 0.3 : sin(time * 2 + p.id) * 0.04;
      part.makeRotationFromEuler(euler.set(-sway, 0, sin(time * 3 + p.id) * 0.06)).setPosition(sx, sy, sz).premultiply(body);
      coat.set(SHIRTS[p.id % SHIRTS.length]!);
      if (p.slimed) coat.multiply(SLIMED);
      add(shirts, part);
      coat.set(p.slimed ? SLIMED : 0xffffff);
      add(rest[p.id % rest.length]!, part);
      // Back to the animal's own coat, for its head and legs.
      coat.set(look.shirts[p.shirt] ?? 0xffffff);
      if (p.slimed) coat.multiply(SLIMED);
    }

    // Head down to eat, up to look around now and then. Frightened animals look at the sky.
    const munching = npc.gesture === 'graze' && sin(time * 0.35 + p.id * 2.4) > -0.5;
    const nod = helpless ? sin(phase) * 0.4 - 0.2 : munching ? model.graze + sin(time * 5 + p.id) * 0.06 : npc.level === 'relaxed' ? sin(phase) * 0.06 : -0.3;
    const look_ = munching || helpless ? 0 : sin(time * 0.6 + p.id * 1.3) * 0.35 * (npc.level === 'relaxed' && speed === 0 ? 1 : 0);
    add(parts.head, part.makeRotationFromEuler(euler.set(nod, look_, 0, 'YXZ')).setPosition(...model.neck).premultiply(body));

    model.hips.forEach((hip, i) => {
      // Legs that are diagonal from each other move together.
      const side = i === 0 || i === 3 ? 1 : -1;
      const swing = helpless ? sin(phase + i * 1.7) * 0.8 : speed > 0 ? sin(phase) * 0.55 * side : npc.mode === 'dazed' ? 0.25 * side : 0;
      const lift = speed > 0 ? max(0, cos(phase) * side) * 0.07 * size!.radius : 0;
      add(parts.leg, part.makeRotationX(swing).setPosition(hip[0], hip[1] + lift, hip[2]).premultiply(body));
    });
  };

  return {
    update(list: readonly Liftable[], alpha: number, time: number, view: ViewArea): void {
      for (const { parts } of herds.values()) for (const m of Object.values(parts)) m.count = 0;
      for (const m of [shirts, ...rest]) m.count = 0;
      for (const p of list) {
        if (p.kind !== 'person' || !view.sees(p.pos, 1.5, 1.5)) continue;
        const { species } = getArchetype(p.npc.archetype);
        if (species) draw(p, species, alpha, time);
      }
      for (const { parts } of herds.values()) {
        for (const m of Object.values(parts)) drawn(m);
      }
      if (riders > 0) for (const m of [shirts, ...rest]) drawn(m);
    },
  };
}
