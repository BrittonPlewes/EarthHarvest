import * as THREE from 'three';
import { getArchetype, HAIR_COLORS, SKIN_TONES, type Gear, type HairStyle, type Headwear } from '../config/npcs';
import { VIEW } from '../config/view';
import { dist2d, type Vec2 } from '../core/math';
import { isReachable, type Liftable, type PersonEntity } from '../entities/liftable';
import { instanced } from './geometry';
import { interpolate } from './interpolate';
import { modelMaterial } from './modelMaterial';
import { BODY, GEAR, HAIR, HEADWEAR, JOINTS } from './models/people';
import { createPose, strike, type PoseId } from './poses';

const X = new THREE.Vector3(1, 0, 0);
const Y = new THREE.Vector3(0, 1, 0);

/** Somebody to draw who isn't walking around, such as a gunner in the back of a truck. */
export interface Figure {
  id: number;
  archetype: string;
  shirt: number;
  pose: PoseId;
  /** Looks up at the sky. */
  worried: boolean;
  pos: THREE.Vector3;
  rot: THREE.Quaternion;
}

/** One of the choices, always the same one for the same person. */
const pick = <T>(choices: readonly T[], id: number, salt: number): T =>
  choices[(Math.imul(id + 1, 2654435761) >>> (salt * 4)) % choices.length]!;

function poseOf({ npc }: PersonEntity): PoseId {
  if (npc.mode === 'dazed') return 'dazed';
  if (npc.mode !== 'walking') return 'panic';
  if (npc.wish.x !== 0 || npc.wish.z !== 0) return npc.level === 'aware' && !npc.orders ? 'run' : 'walk';
  return npc.orders?.aiming ? 'aim' : (npc.gesture ?? 'idle');
}

/** Draws every person with a handful of instanced meshes, one per kind of body part. */
export function createPeopleView(scene: THREE.Object3D, capacity: number) {
  const material = modelMaterial();
  const all: THREE.InstancedMesh[] = [];
  const mesh = (geometry: THREE.BufferGeometry, perPerson = 1): THREE.InstancedMesh => {
    const m = instanced(geometry, material, capacity * perPerson);
    m.count = 0;
    all.push(m);
    return m;
  };
  const each = <K extends string, V>(made: Record<K, V>, geometry: (v: V) => THREE.BufferGeometry): Record<K, THREE.InstancedMesh> =>
    Object.fromEntries(Object.entries<V>(made).map(([k, v]) => [k, mesh(geometry(v))])) as Record<K, THREE.InstancedMesh>;
  const part = {
    head: mesh(BODY.head()),
    torso: mesh(BODY.torso()),
    pelvis: mesh(BODY.pelvis()),
    upperArm: mesh(BODY.upperArm(), 2),
    forearm: mesh(BODY.forearm(), 2),
    thigh: mesh(BODY.thigh(), 2),
    shin: mesh(BODY.shin(), 2),
  };
  const hair: Record<HairStyle, THREE.InstancedMesh> = each(HAIR, (make) => make());
  const headwear: Record<Headwear, THREE.InstancedMesh> = each(HEADWEAR, (make) => make());
  const gear: Record<Gear, THREE.InstancedMesh> = each(GEAR, ({ make }) => make());
  scene.add(...all);

  const pos = new THREE.Vector3();
  const rot = new THREE.Quaternion();
  const turn = new THREE.Quaternion();
  const scale = new THREE.Vector3();
  const body = new THREE.Matrix4();
  const wide = new THREE.Matrix4();
  const head = new THREE.Matrix4();
  const upper = new THREE.Matrix4();
  const lower = new THREE.Matrix4();
  const euler = new THREE.Euler();
  const skin = new THREE.Color();
  const shirt = new THREE.Color();
  const pants = new THREE.Color();
  const locks = new THREE.Color();
  const pose = createPose();

  const add = (m: THREE.InstancedMesh, place: THREE.Matrix4, color?: THREE.Color): void => {
    m.setMatrixAt(m.count, place);
    if (color) m.setColorAt(m.count, color);
    m.count++;
  };
  const joint = (out: THREE.Matrix4, parent: THREE.Matrix4, x: number, y: number, bend: number, spread = 0): THREE.Matrix4 =>
    out.makeRotationFromEuler(euler.set(bend, 0, spread, 'XZY')).setPosition(x, y, 0).premultiply(parent);

  const walker: Figure = { id: 0, archetype: '', shirt: 0, pose: 'idle', worried: false, pos, rot };

  const draw = (p: Figure, time: number): void => {
    if (part.head.count >= capacity) return;
    const { look } = getArchetype(p.archetype);
    strike(pose, p.pose, time * 9 + p.id * 1.7);
    if (p !== walker) {
      pos.copy(p.pos);
      rot.copy(p.rot);
    }
    pos.y += pose.rise * look.scale;
    rot.multiply(turn.setFromAxisAngle(Y, pose.twist)).multiply(turn.setFromAxisAngle(X, pose.lean));
    body.compose(pos, rot, scale.setScalar(look.scale));
    wide.copy(body).scale(scale.set(look.build, 1, 1 + (look.build - 1) * 1.6));

    skin.set(pick(SKIN_TONES, p.id, 0));
    locks.set(pick(HAIR_COLORS, p.id, 1));
    pants.set(pick(look.pants, p.id, 2));
    shirt.set(look.shirts[p.shirt] ?? 0xffffff);

    add(part.torso, wide, shirt);
    add(part.pelvis, wide, pants);
    // Worried people look up at the sky.
    const up = p.worried ? -0.35 : 0;
    joint(head, body, 0, JOINTS.neck, pose.nod + up);
    add(part.head, head, skin);
    for (const style of pick(look.hair, p.id, 3)) add(hair[style], head, locks);
    if (look.headwear) add(headwear[look.headwear], head);

    for (const i of [0, 1] as const) {
      const side = i === 0 ? 1 : -1;
      joint(upper, body, JOINTS.shoulder.x * look.build * side, JOINTS.shoulder.y, pose.shoulder[i], pose.spread[i]);
      add(part.upperArm, upper, shirt);
      joint(lower, upper, 0, JOINTS.elbow, pose.elbow[i]);
      add(part.forearm, lower, skin);
      if (i === 1) for (const g of look.gear ?? []) if (GEAR[g].held) add(gear[g], lower);
      joint(upper, body, JOINTS.hip.x * look.build * side, JOINTS.hip.y, pose.hip[i]);
      add(part.thigh, upper, pants);
      joint(lower, upper, 0, JOINTS.knee, pose.knee[i]);
      add(part.shin, lower, pants);
    }
    for (const g of look.gear ?? []) if (!GEAR[g].held) add(gear[g], wide);
  };

  return {
    update(items: readonly Liftable[], riders: readonly Figure[], alpha: number, time: number, focus: Vec2): void {
      for (const m of all) m.count = 0;
      for (const p of items) {
        if (p.kind !== 'person' || !isReachable(p) || dist2d(p.pos, focus) > VIEW.drawDistance) continue;
        interpolate(p, alpha, pos, rot);
        walker.id = p.id;
        walker.archetype = p.npc.archetype;
        walker.shirt = p.shirt;
        walker.pose = poseOf(p);
        walker.worried = p.npc.level !== 'relaxed' && !p.npc.orders;
        draw(walker, time);
      }
      for (const r of riders) if (dist2d(r.pos, focus) <= VIEW.drawDistance) draw(r, time);
      for (const m of all) {
        m.instanceMatrix.needsUpdate = true;
        if (m.instanceColor) m.instanceColor.needsUpdate = true;
      }
    },
  };
}
