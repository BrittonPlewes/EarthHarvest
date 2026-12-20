import RAPIER from '@dimforge/rapier3d-compat';
import { LOOP } from '../config/loop';
import { NPC_BODY } from '../config/npcs';
import { PHYSICS } from '../config/physics';
import type { ObstacleShape } from '../config/props';
import { yawQuat, type Vec2, type Vec3 } from '../core/math';
import { archSolid } from '../world/arch';
import { mesaSolid } from '../world/mesaShape';
import type { Terrain } from '../world/terrain';

let ready: Promise<void> | null = null;
/** Loads the physics engine. Must finish before any world is created. */
export const initPhysics = (): Promise<void> => (ready ??= RAPIER.init());

/** Vehicles and walking people ignore the ground, because they are kept at the right height by hand. */
const GROUND_GROUP = 0x0001;
const ALL = 0xffff;
const groups = (memberships: number, filter: number): number => ((memberships << 16) | filter) >>> 0;
const NOT_GROUND = groups(ALL, ALL & ~GROUND_GROUP);

export function createWorld(terrain: Terrain): RAPIER.World {
  const world = new RAPIER.World({ x: 0, y: PHYSICS.gravity, z: 0 });
  world.timestep = LOOP.stepSec;
  const { tiles, extent, heights } = terrain.grid;
  const n = tiles + 1;
  // Rapier wants heights column by column.
  const byColumn = new Float32Array(heights.length);
  for (let row = 0; row < n; row++) for (let col = 0; col < n; col++) byColumn[col * n + row] = heights[row * n + col]!;
  world.createCollider(
    RAPIER.ColliderDesc.heightfield(tiles, tiles, byColumn, { x: extent * 2, y: 1, z: extent * 2 })
      .setFriction(0.9)
      .setCollisionGroups(groups(GROUND_GROUP, ALL)),
  );
  for (const m of terrain.mesas) {
    const { vertices, indices } = mesaSolid(m);
    // Oriented: solid all the way through, instead of just a skin.
    const flags = RAPIER.TriMeshFlags.ORIENTED | RAPIER.TriMeshFlags.FIX_INTERNAL_EDGES;
    world.createCollider(RAPIER.ColliderDesc.trimesh(vertices, indices, flags).setFriction(0.6));
  }
  for (const a of terrain.arches) {
    const { vertices, indices } = archSolid(a);
    // Slippery, so nothing stays on top of it.
    const shell = RAPIER.ColliderDesc.trimesh(vertices, indices, RAPIER.TriMeshFlags.FIX_INTERNAL_EDGES);
    world.createCollider(shell.setFriction(0).setFrictionCombineRule(RAPIER.CoefficientCombineRule.Min));
  }
  return world;
}

/** Height of the ground itself, as physics sees it. Used to check that it matches the terrain. */
export function rayToGround(world: RAPIER.World, x: number, z: number): number | null {
  const top = 200;
  const ray = new RAPIER.Ray({ x, y: top, z }, { x: 0, y: -1, z: 0 });
  const hit = world.castRay(ray, top * 2, true, undefined, groups(ALL, GROUND_GROUP), undefined, undefined, (c) =>
    c.collisionGroups() >>> 16 === GROUND_GROUP,
  );
  return hit && top - hit.timeOfImpact;
}

/** Something anchored to the ground: it blocks, but can't be lifted. */
export function addObstacle(world: RAPIER.World, shape: ObstacleShape, at: Vec3, yaw: number, scale: number): RAPIER.Collider {
  const h = shape.halfHeight * scale;
  const desc =
    'radius' in shape
      ? RAPIER.ColliderDesc.cylinder(h, shape.radius * scale)
      : RAPIER.ColliderDesc.cuboid(shape.halfWidth * scale, h, shape.halfLength * scale);
  return world.createCollider(desc.setTranslation(at.x, at.y + h, at.z).setRotation(yawQuat(yaw)));
}

/** Nothing rubs against it. */
export function makeSlippery(collider: RAPIER.Collider): void {
  collider.setFriction(0);
  collider.setFrictionCombineRule(RAPIER.CoefficientCombineRule.Min);
}

export function addPersonBody(world: RAPIER.World, { x, y, z }: Vec3, size: { radius: number; halfSegment: number; flat: boolean; stand: number }, massKg: number): RAPIER.RigidBody {
  const { radius, halfSegment, flat, stand } = size;
  const body = world.createRigidBody(
    RAPIER.RigidBodyDesc.dynamic().setTranslation(x, y + stand + 0.02, z).lockRotations().setAngularDamping(NPC_BODY.angularDamping).setCcdEnabled(true),
  );
  // Low friction, because people are moved by setting their speed directly.
  const shape = RAPIER.ColliderDesc.capsule(halfSegment, radius).setMass(massKg).setFriction(0.3);
  if (flat) shape.setRotation({ x: Math.SQRT1_2, y: 0, z: 0, w: Math.SQRT1_2 });
  world.createCollider(shape, body);
  setGroundPhysics(body, false);
  return body;
}

/** Off: the body is carried over the ground by hand. On: it falls, lands and tumbles. */
export function setGroundPhysics(body: RAPIER.RigidBody, on: boolean): void {
  body.setGravityScale(on ? 1 : 0, true);
  body.collider(0).setCollisionGroups(on ? groups(ALL, ALL) : NOT_GROUND);
}

export function addBoxBody(
  world: RAPIER.World,
  { x, y, z }: Vec3,
  yaw: number,
  half: number,
  massKg: number,
): RAPIER.RigidBody {
  const body = world.createRigidBody(
    RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(x, y + half + 0.02, z)
      .setRotation(yawQuat(yaw))
      .setCcdEnabled(true),
  );
  world.createCollider(
    RAPIER.ColliderDesc.cuboid(half, half, half).setMass(massKg).setFriction(0.8).setRestitution(0.15),
    body,
  );
  return body;
}

/** A vehicle that stays upright and steers about its vertical axis. */
export function addVehicleBody(
  world: RAPIER.World,
  at: Vec3,
  yaw: number,
  half: { width: number; height: number; length: number },
  massKg: number,
): RAPIER.RigidBody {
  const body = world.createRigidBody(
    RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(at.x, at.y + half.height, at.z)
      .setRotation(yawQuat(yaw))
      .setGravityScale(0)
      .setCcdEnabled(true)
      .enabledRotations(false, true, false),
  );
  // No friction: driving sets the speed directly.
  world.createCollider(
    RAPIER.ColliderDesc.cuboid(half.width, half.height, half.length)
      .setMass(massKg)
      .setFriction(0)
      .setCollisionGroups(NOT_GROUND)
      .setFrictionCombineRule(RAPIER.CoefficientCombineRule.Min),
    body,
  );
  return body;
}

/** On: the vehicle falls, lands and lies however it ends up. Off: it is driven, always upright. */
export function setVehicleLoose(body: RAPIER.RigidBody, on: boolean): void {
  const c = body.collider(0);
  c.setCollisionGroups(on ? groups(ALL, ALL) : NOT_GROUND);
  c.setFriction(on ? 0.8 : 0);
  body.setGravityScale(on ? 1 : 0, true);
  body.setAngularDamping(on ? 1 : 0);
  body.setEnabledRotations(on, true, on, true);
}

export function areTouching(world: RAPIER.World, a: RAPIER.Collider, b: RAPIER.Collider): boolean {
  let touching = false;
  world.contactPair(a, b, (m) => {
    if (m.numContacts() > 0) touching = true;
  });
  return touching;
}

const FEELER_HEIGHT = 0.6;

/** Distance along the ground to the first anchored thing in a direction, or null if the way is clear. */
export function distanceToObstacle(
  world: RAPIER.World,
  terrain: Terrain,
  from: Vec2,
  yaw: number,
  maxDistance: number,
): number | null {
  const dir = { x: Math.sin(yaw), z: Math.cos(yaw) };
  const start = terrain.heightAt(from.x, from.z);
  const end = terrain.heightAt(from.x + dir.x * maxDistance, from.z + dir.z * maxDistance);
  const ray = new RAPIER.Ray(
    { x: from.x, y: start + FEELER_HEIGHT, z: from.z },
    { x: dir.x, y: (end - start) / maxDistance, z: dir.z }, // follows the slope
  );
  return world.castRay(ray, maxDistance, true, RAPIER.QueryFilterFlags.ONLY_FIXED, NOT_GROUND)?.timeOfImpact ?? null;
}
