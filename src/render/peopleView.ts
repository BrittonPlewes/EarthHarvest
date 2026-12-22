import * as THREE from 'three';
import { getArchetype, HAIR_COLORS, SKIN_TONES, type Gear, type HairStyle, type Headwear } from '../config/npcs';
import { dist2d } from '../core/math';
import { type Liftable, type PersonEntity } from '../entities/liftable';
import { drawn, instanced } from './geometry';
import { interpolate } from './interpolate';
import { glares, lightBeams } from './lightBeams';
import { modelMaterial } from './modelMaterial';
import { BODY, GEAR, HAIR, HEADWEAR, JOINTS } from './models/people';
import { createPose, strike, type PoseId } from './poses';
import { PROTEST } from '../config/protest';
import { signTexture } from './signs';
import { bar } from './models/shapes';
import type { ViewArea } from './viewArea';

/**
 * Flashlights point a little downward while someone looks around, and at the ship once they suspect it.
 * A beam is this long, and this wide for each meter. Aimed ones are brighter: that is bad news for the ship.
 */
const FLASHLIGHT = { pitch: -0.13, length: 9, spread: 0.3, aimedSpread: 0.13, strength: 0.5, aimedStrength: 1, glare: 3.2, hand: 0.5 } as const;

/** Someone outside the picture is still drawn if their light may reach into it. */
const SHINE_REACH = 30;

const SLIME = new THREE.Color(0x7d9a26);
const X = new THREE.Vector3(1, 0, 0);
const Y = new THREE.Vector3(0, 1, 0);
const Z = new THREE.Vector3(0, 0, 1);

/** Somebody to draw who isn't walking around, such as a gunner in the back of a truck. */
export interface Figure {
  id: number;
  archetype: string;
  shirt: number;
  pose: PoseId;
  /** Covered in sewage. */
  slimed?: boolean;
  /** Looks up at the sky. */
  worried: boolean;
  pos: THREE.Vector3;
  rot: THREE.Quaternion;
  /** How far up they point a flashlight, in radians, if they hold one out. */
  shine?: number | null;
  /** How far away the thing is that they shine at. */
  reach?: number | null;
}

/** One of the choices, always the same one for the same person. */
const pick = <T>(choices: readonly T[], id: number, salt: number): T =>
  choices[(Math.imul(id + 1, 2654435761) >>> (salt * 4)) % choices.length]!;

function poseOf({ npc }: PersonEntity): PoseId {
  if (npc.mode === 'dazed') return 'dazed';
  if (npc.mode !== 'walking') return 'panic';
  const { gesture, orders } = npc;
  if (gesture === 'sick') return 'sick';
  if (npc.wish.x !== 0 || npc.wish.z !== 0) return npc.level === 'aware' && !orders && !getArchetype(npc.archetype).gun ? 'run' : 'walk';
  if (orders?.aiming) return 'aim';
  return gesture && gesture !== 'graze' ? gesture : 'idle';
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
    hiveHead: mesh(BODY.hiveHead()),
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
  // Signs held up high: a stick, and a board with a picture or words on both sides.
  const stick = mesh(bar([0, -0.05, -0.02], [0, 1.35, -0.02], 0.025, 0x9a7650));
  const card = new THREE.MeshLambertMaterial({ color: 0xb08a5c });
  const board = new THREE.BoxGeometry(1, 0.75, 0.025).translate(0, 1.15, 0.01);
  const signs = PROTEST.signs.map((s, k) => {
    const face = new THREE.MeshLambertMaterial({ map: signTexture(s, k) });
    const m = new THREE.InstancedMesh(board, [card, card, card, card, face, face], capacity);
    m.castShadow = true;
    m.frustumCulled = false;
    m.count = 0;
    all.push(m);
    return m;
  });
  const beams = lightBeams(0xfff0c0, FLASHLIGHT.strength, capacity);
  const aimed = lightBeams(0xfff0c0, FLASHLIGHT.aimedStrength, capacity);
  const glare = glares(0xfff0c0, 1, capacity);
  scene.add(...all, beams, aimed, glare);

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
  const hand = new THREE.Vector3();
  const way = new THREE.Vector3();
  const aim = new THREE.Quaternion();
  const size = new THREE.Vector3();
  const beam = new THREE.Matrix4();
  const grip = new THREE.Vector3();
  const held = new THREE.Matrix4();

  const add = (m: THREE.InstancedMesh, place: THREE.Matrix4, color?: THREE.Color): void => {
    m.setMatrixAt(m.count, place);
    if (color) m.setColorAt(m.count, color);
    m.count++;
  };
  const joint = (out: THREE.Matrix4, parent: THREE.Matrix4, x: number, y: number, bend: number, spread = 0): THREE.Matrix4 =>
    out.makeRotationFromEuler(euler.set(bend, 0, spread, 'XZY')).setPosition(x, y, 0).premultiply(parent);

  const walker: Figure = { id: 0, archetype: '', shirt: 0, pose: 'idle', worried: false, pos, rot };

  const draw = (p: Figure, time: number): void => {
    if (part.torso.count >= capacity) return;
    const { look, hive } = getArchetype(p.archetype);
    // Bows run around the hall in waves, so those next to each other bow almost together.
    strike(pose, p.pose, time * 9 + (p.pose === 'bow' ? Math.atan2(p.pos.x, p.pos.z) * 12 : p.id * 1.7));
    // Anyone with a sign holds it up, unless they are running for their life.
    const signed = look.sign === true && (p.pose === 'idle' || p.pose === 'walk' || p.pose === 'dance' || p.pose === 'wave');
    if (signed) {
      pose.shoulder[1] = -2.8 + Math.sin(time * 3 + p.id * 2.3) * 0.13;
      pose.spread[1] = -0.12;
      pose.elbow[1] = -0.15;
    }
    const shine = p.shine ?? null;
    if (shine !== null) {
      // The right arm, straight out along the beam.
      pose.shoulder[1] = -Math.PI / 2 - shine;
      pose.spread[1] = pose.elbow[1] = 0;
    }
    if (p !== walker) {
      pos.copy(p.pos);
      rot.copy(p.rot);
    }
    pos.y += pose.rise * look.scale;
    rot.multiply(turn.setFromAxisAngle(Y, pose.twist)).multiply(turn.setFromAxisAngle(X, pose.lean));
    body.compose(pos, rot, scale.setScalar(look.scale));
    wide.copy(body).scale(scale.set(look.build, 1, 1 + (look.build - 1) * 1.6));

    skin.set(pick(hive?.skins ?? SKIN_TONES, p.id, 0));
    locks.set(pick(HAIR_COLORS, p.id, 1));
    pants.set(pick(look.pants, p.id, 2));
    shirt.set(look.shirts[p.shirt] ?? 0xffffff);
    if (p.slimed) for (const c of [skin, locks, pants, shirt]) c.lerp(SLIME, 0.65);

    add(part.torso, wide, shirt);
    add(part.pelvis, wide, pants);
    // Worried people look up at the sky.
    const up = p.worried ? -0.35 : 0;
    joint(head, body, 0, JOINTS.neck, pose.nod + up);
    add(hive ? part.hiveHead : part.head, head, skin);
    for (const style of pick(look.hair, p.id, 3)) add(hair[style], head, locks);
    if (look.headwear) add(headwear[look.headwear], head);

    for (const i of [0, 1] as const) {
      const side = i === 0 ? 1 : -1;
      joint(upper, body, JOINTS.shoulder.x * look.build * side, JOINTS.shoulder.y, pose.shoulder[i], pose.spread[i]);
      add(part.upperArm, upper, shirt);
      joint(lower, upper, 0, JOINTS.elbow, pose.elbow[i]);
      add(part.forearm, lower, skin);
      if (i === 1) for (const g of look.gear ?? []) if (GEAR[g].held) add(gear[g], lower);
      if (i === 1 && signed) {
        grip.set(0, -0.3, 0).applyMatrix4(lower);
        held.copy(body).setPosition(grip);
        add(stick, held);
        add(signs[pick(signs.map((_, k) => k), p.id, 5)]!, held);
      }
      joint(upper, body, JOINTS.hip.x * look.build * side, JOINTS.hip.y, pose.hip[i]);
      add(part.thigh, upper, pants);
      joint(lower, upper, 0, JOINTS.knee, pose.knee[i]);
      add(part.shin, lower, pants);
    }
    for (const g of look.gear ?? []) if (!GEAR[g].held) add(gear[g], wide);
    if (shine === null) return;
    // From the flashlight, at the end of the arm.
    way.set(0, Math.sin(shine), Math.cos(shine));
    hand.set(-JOINTS.shoulder.x * look.build, JOINTS.shoulder.y, 0).addScaledVector(way, 0.75).applyMatrix4(body);
    way.transformDirection(body);
    const length = p.reach ?? FLASHLIGHT.length;
    const width = length * (p.reach ? FLASHLIGHT.aimedSpread : FLASHLIGHT.spread);
    if (p.reach) glare.setMatrixAt(glare.count++, beam.makeScale(FLASHLIGHT.glare, FLASHLIGHT.glare, FLASHLIGHT.glare).setPosition(hand));
    const to = p.reach ? aimed : beams;
    to.setMatrixAt(to.count++, beam.compose(hand, aim.setFromUnitVectors(Z, way), size.set(width, width, length)));
  };

  return {
    update(items: readonly Liftable[], riders: readonly Figure[], alpha: number, time: number, view: ViewArea): void {
      const { ship } = view;
      for (const m of all) m.count = 0;
      beams.count = aimed.count = glare.count = 0;
      for (const p of items) {
        if (p.kind !== 'person' || p.npc.mode === 'hidden' || !view.sees(p.pos, p.npc.shining ? SHINE_REACH : 1.5, 2)) continue;
        const { species, watch } = getArchetype(p.npc.archetype);
        if (species) continue; // drawn by the animals view
        interpolate(p, alpha, pos, rot);
        walker.id = p.id;
        walker.archetype = p.npc.archetype;
        walker.shirt = p.shirt;
        walker.slimed = p.slimed ?? false;
        walker.pose = poseOf(p);
        walker.worried = p.npc.level !== 'relaxed' && !p.npc.orders;
        // Nobody points a light while running for their life.
        const holding = watch && p.npc.sickSec === 0 && p.npc.mode === 'walking' && walker.pose !== 'run';
        const away = dist2d(p.pos, ship);
        walker.shine = !holding ? null : p.npc.shining ? Math.atan2(ship.y - p.pos.y - FLASHLIGHT.hand, away) : FLASHLIGHT.pitch;
        walker.reach = holding && p.npc.shining ? Math.hypot(away, ship.y - p.pos.y) * 1.6 : null;
        draw(walker, time);
      }
      for (const r of riders) if (view.sees(r.pos, 1.5, 2)) draw(r, time);
      for (const m of [beams, aimed, glare, ...all]) drawn(m);
    },
  };
}
