import { AWARENESS } from '../../config/awareness';
import { HEAT } from '../../config/heat';
import { getArchetype } from '../../config/npcs';
import type { PersonEntity } from '../../entities/liftable';
import { isSafe } from './awareness';
import type { NpcWorld, Shelter } from './npcWorld';

/** Hidden people leave the physics world, and the beam can't reach them. */
export function enterShelter(p: PersonEntity, shelter: Shelter, world: NpcWorld): void {
  shelter.occupants++;
  shelter.entered = p;
  p.npc.shelter = shelter;
  p.npc.mode = 'hidden';
  p.npc.timer = 0;
  p.npc.callingSec = 0;
  p.npc.wish = { x: 0, z: 0 };
  p.body.setLinvel({ x: 0, y: 0, z: 0 }, false);
  p.body.setEnabled(false);
  world.emit({ type: 'hid', name: p.name, place: shelter.name });
}

/** Calls the authorities, then comes back out, at the spot where they went in, once it seems safe. They are still on edge. */
export function stepHidden(p: PersonEntity, world: NpcWorld, dt: number): void {
  const { npc } = p;
  if (npc.callingSec !== null) {
    npc.callingSec += dt;
    if (npc.callingSec < (getArchetype(npc.archetype).callSec ?? HEAT.callSec) * world.callTime) return;
    npc.callingSec = null;
    world.reportCall(p.pos);
    world.emit({ type: 'called', name: p.name });
  }
  if (npc.settled || npc.awareness > AWARENESS.comeOut.awareness || !isSafe(p, world)) return;
  leaveShelter(p);
}

/** Puts someone indoors from the start, such as a guest in a diner. They stay until something brings them out. */
export function settleInside(p: PersonEntity, shelter: Shelter): void {
  shelter.occupants++;
  p.npc.shelter = shelter;
  p.npc.mode = 'hidden';
  p.npc.settled = true;
  p.body.setEnabled(false);
}

export function leaveShelter(p: PersonEntity): void {
  const { npc } = p;
  npc.settled = false;
  npc.callingSec = null;
  if (npc.shelter) npc.shelter.occupants--;
  npc.shelter = null;
  npc.mode = 'walking';
  npc.timer = 0;
  npc.wander.target = null;
  p.body.setEnabled(true);
}
