import { NPC_BODY } from '../../../config/npcs';
import { dist2d, type Vec2 } from '../../../core/math';
import type { PersonEntity } from '../../../entities/liftable';
import type { NpcWorld } from '../npcWorld';

/** Heads for a spot at the given speed, going around any mesa in between. */
export function headFor(person: PersonEntity, goal: Vec2, speed: number, world: NpcWorld): void {
  const { pos, npc } = person;
  const next = world.terrain.routeTo(pos, goal, NPC_BODY.mesaMargin);
  const d = dist2d(next, pos) || 1;
  npc.wish = { x: ((next.x - pos.x) / d) * speed, z: ((next.z - pos.z) / d) * speed };
}
