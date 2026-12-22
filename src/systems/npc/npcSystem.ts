import { setGroundPhysics } from '../../physics/physics';
import { bodyOf, getArchetype, NPC_BODY, type NpcArchetype } from '../../config/npcs';
import { clamp, yawQuat, type Vec3 } from '../../core/math';
import { AWARENESS } from '../../config/awareness';
import { ESCAPE } from '../../config/containment';
import type { Rng } from '../../core/rng';
import type { NpcMode, PersonEntity } from '../../entities/liftable';
import { stepAwareness } from './awareness';
import { BEHAVIORS } from './behaviors';
import { stepHidden } from './hiding';
import type { NpcWorld } from './npcWorld';
import { seesShip } from './stimuli';

/** Height still to go to stand on the ground where this person will be next. */
function riseNeeded(p: PersonEntity, stand: number, { terrain }: NpcWorld, dt: number): number {
  const { pos, npc } = p;
  return terrain.heightAt(pos.x + npc.wish.x * dt, pos.z + npc.wish.z * dt) + stand + NPC_BODY.footGap - pos.y;
}

function setMode(p: PersonEntity, mode: NpcMode): void {
  setGroundPhysics(p.body, mode !== 'walking');
  p.npc.mode = mode;
  p.npc.timer = 0;
}

export function onNpcLifted(p: PersonEntity): void {
  setMode(p, 'lifted');
  if (p.npc.escape) Object.assign(p.npc.escape, { stops: null, waiting: false });
  p.body.setEnabledRotations(true, true, true, true);
}

export function onNpcReleased(p: PersonEntity): void {
  setMode(p, 'falling');
  // Nobody shrugs off being abducted.
  p.npc.awareness = 1;
  p.npc.level = 'aware';
}

/** Thrown to the ground by something violent. Gets up again after a while. */
export function knockDown(p: PersonEntity, velocity: Vec3): void {
  setMode(p, 'falling');
  p.body.setEnabledRotations(true, true, true, true);
  p.body.setLinvel(velocity, true);
  p.body.setAngvel({ x: velocity.z, y: 0, z: -velocity.x }, true);
}

function standUp(p: PersonEntity): void {
  setMode(p, 'walking');
  const { pos, body, npc } = p;
  // Lying down, the body's center is low; raise it so nobody stands up into the ground.
  const size = bodyOf(getArchetype(npc.archetype));
  const lift = size.stand - size.radius;
  body.setTranslation({ x: pos.x, y: pos.y + lift, z: pos.z }, true);
  body.setLinvel({ x: 0, y: 0, z: 0 }, true);
  body.setAngvel({ x: 0, y: 0, z: 0 }, true);
  body.setRotation(yawQuat(npc.yaw), true);
  body.setEnabledRotations(false, false, false, true);
  // Wherever they landed is home now.
  npc.home = { x: pos.x, z: pos.z };
  npc.wander.target = null;
}

/** Turns toward where they want to face. Most people do that at once. */
function turn(p: PersonEntity, from: number, { turnRate }: NpcArchetype, dt: number): void {
  const { npc } = p;
  npc.heading = npc.yaw;
  if (turnRate === undefined) return;
  const gap = Math.atan2(Math.sin(npc.heading - from), Math.cos(npc.heading - from));
  npc.yaw = Math.abs(gap) < 1e-3 ? from : from + clamp(gap, -turnRate * dt, turnRate * dt);
}

/** Walks around whatever is in the way: if barely moving, veer off to one side for a moment. */
function avoidObstacles(p: PersonEntity, rng: Rng, dt: number): void {
  const { npc, body } = p;
  const wanted = Math.hypot(npc.wish.x, npc.wish.z);
  if (npc.detour.sec > 0) {
    npc.detour.sec -= dt;
    const c = Math.cos(npc.detour.angle);
    const s = Math.sin(npc.detour.angle);
    npc.wish = { x: npc.wish.x * c - npc.wish.z * s, z: npc.wish.x * s + npc.wish.z * c };
    return;
  }
  const v = body.linvel();
  const blocked = wanted > 0 && Math.hypot(v.x, v.z) < wanted * NPC_BODY.blockedSpeedShare;
  npc.detour.blockedSec = blocked ? npc.detour.blockedSec + dt : 0;
  if (npc.detour.blockedSec < NPC_BODY.blockedSec) return;
  npc.detour = {
    blockedSec: 0,
    sec: NPC_BODY.detourSec,
    angle: rng.next() < 0.5 ? NPC_BODY.detourAngle : -NPC_BODY.detourAngle,
  };
}

/** Keeps people who lie on a slope from rolling down it. */
function slowTumble(p: PersonEntity, { terrain }: NpcWorld, dt: number): void {
  if (p.pos.y - terrain.surfaceAt(p.pos.x, p.pos.z) >= NPC_BODY.groundDragHeight) return;
  const v = p.body.linvel();
  const keep = Math.exp(-NPC_BODY.groundDrag * dt);
  p.body.setLinvel({ x: v.x * keep, y: v.y, z: v.z * keep }, true);
}

/** The hive's own don't get nervous. What they do follows from what they were told. */
const STANCES = { honor: 'relaxed', aim: 'alarmed', fight: 'aware' } as const;

const ESCAPING = ['escape'] as const;
/** On board, nobody is surprised to see the ship. In a cell they are resigned to it, and once out most of them panic. */
function settleNerves({ npc }: PersonEntity): void {
  if (npc.contained) {
    npc.awareness = 0;
    npc.level = 'relaxed';
  } else if (npc.awareness >= 1 || ESCAPE.calm[npc.archetype] === undefined) {
    npc.awareness = 1;
    npc.level = 'aware';
  } else {
    npc.awareness = AWARENESS.stages.curious;
    npc.level = 'curious';
  }
}

export function stepNpc(p: PersonEntity, world: NpcWorld, rng: Rng, dt: number): void {
  const { npc, body } = p;
  const archetype = getArchetype(npc.archetype);
  if (npc.guard) npc.level = STANCES[npc.guard];
  else if (npc.contained || npc.escape) settleNerves(p);
  else stepAwareness(p, archetype, world, dt);
  npc.shining = false;
  switch (npc.mode) {
    case 'lifted':
      return;
    case 'hidden':
      stepHidden(p, world, dt);
      return;
    case 'falling': {
      const v = body.linvel();
      slowTumble(p, world, dt);
      npc.timer = Math.hypot(v.x, v.y, v.z) < NPC_BODY.landedSpeed ? npc.timer + dt : 0;
      if (npc.timer >= NPC_BODY.landedSec) setMode(p, 'dazed');
      return;
    }
    case 'dazed':
      slowTumble(p, world, dt);
      npc.timer += dt;
      if (npc.timer >= NPC_BODY.stunSec) standUp(p);
      return;
    case 'walking': {
      npc.wish = { x: 0, z: 0 };
      npc.gesture = null;
      const yawBefore = npc.yaw;
      npc.yaw = npc.heading;
      if (npc.sickSec > 0) {
        npc.sickSec = Math.max(0, npc.sickSec - dt);
        npc.gesture = 'sick';
        // Once they can breathe again, they want to get out of there.
        if (npc.sickSec === 0 && !npc.orders) npc.awareness = 1;
      } else {
        for (const id of npc.escape && !npc.contained ? ESCAPING : archetype.behaviors[npc.level]) {
          if (BEHAVIORS[id]({ person: p, archetype, world, rng, dt })) break;
        }
      }
      if (!body.isEnabled()) return; // just went into hiding
      avoidObstacles(p, rng, dt);
      const moving = npc.wish.x !== 0 || npc.wish.z !== 0;
      if (moving) npc.yaw = Math.atan2(npc.wish.x, npc.wish.z);
      turn(p, yawBefore, archetype, dt);
      npc.shining = archetype.watch !== undefined && npc.sickSec === 0 && (npc.level === 'suspicious' || npc.level === 'alarmed') && !moving && seesShip(p, world);
      const v = body.linvel();
      const rise = riseNeeded(p, bodyOf(archetype).stand, world, dt);
      if (!moving && npc.yaw === yawBefore && Math.abs(rise) < 0.01 && Math.hypot(v.x, v.y, v.z) < 0.05) return; // let idle bodies sleep
      // Someone above the ground, such as on a crate that was pulled away, drops down to it.
      const y = Math.max((rise / dt) * 0.3, -NPC_BODY.stepDownSpeed);
      body.setLinvel({ x: npc.wish.x, y, z: npc.wish.z }, true);
      body.setRotation(yawQuat(npc.yaw), true);
    }
  }
}
