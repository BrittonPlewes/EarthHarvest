import type RAPIER from '@dimforge/rapier3d-compat';
import { getArchetype } from '../config/npcs';
import type { Vec3 } from '../core/math';
import type { Rng } from '../core/rng';
import { addPersonBody } from '../physics/physics';
import { initialTransform, type PersonEntity } from './liftable';

export function createPerson(world: RAPIER.World, id: number, archetype: string, at: Vec3, rng: Rng): PersonEntity {
  const a = getArchetype(archetype);
  const body = addPersonBody(world, at, a.look.scale, a.massKg);
  return {
    kind: 'person',
    id,
    name: a.name,
    massKg: a.massKg,
    value: a.value,
    body,
    ...initialTransform(body),
    shirt: rng.int(0, a.look.shirts.length - 1),
    npc: {
      archetype,
      mode: 'walking',
      timer: 0,
      home: { x: at.x, z: at.z },
      wish: { x: 0, z: 0 },
      yaw: 0,
      gesture: null,
      awareness: 0,
      level: 'relaxed',
      nerves: 0,
      shelter: null,
      settled: false,
      callingSec: null,
      orders: null,
      detour: { blockedSec: 0, sec: 0, angle: 0 },
      wander: { target: null, waitSec: rng.range(0, a.pauseSec[1]), walkSec: 0 },
    },
  };
}
