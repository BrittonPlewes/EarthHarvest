import type { LevelConfig } from '../config/level';
import type { PropId, SceneryKind } from '../config/props';
import { dist2d, type Vec2 } from '../core/math';
import { createRng, type Rng } from '../core/rng';
import type { MesaSpot } from './terrain';

export interface SceneryItem extends Vec2 {
  kind: SceneryKind;
  yaw: number;
  scale: number;
}
export interface LevelLayout {
  people: (Vec2 & { archetype: string })[];
  props: (Vec2 & { prop: PropId; yaw: number })[];
  scenery: SceneryItem[];
  mesas: MesaSpot[];
  rim: MesaSpot[];
  /** Places that need level ground. */
  flats: (Vec2 & { radius: number })[];
}

const EDGE = 6;
const TRIES = 60;

function pickWeighted(rng: Rng, roster: LevelConfig['roster']): string {
  let roll = rng.next() * roster.reduce((s, r) => s + r.weight, 0);
  for (const r of roster) {
    roll -= r.weight;
    if (roll < 0) return r.archetype;
  }
  throw new Error('Level roster is empty');
}

/** A wall of cliffs just outside the playable area, close enough together to leave no gaps. */
function createRim(config: LevelConfig, rng: Rng): MesaSpot[] {
  const rim: MesaSpot[] = [];
  const reach = config.halfSize + config.rim.radius[1];
  const steps = Math.ceil((reach * 2) / (config.rim.radius[0] * 1.5));
  for (let side = 0; side < 4; side++) {
    for (let i = 0; i < steps; i++) {
      const radius = rng.range(...config.rim.radius);
      const along = -reach + ((i + 0.5) / steps) * reach * 2;
      const out = config.halfSize + radius + rng.range(0.5, 3);
      const [x, z] = side === 0 ? [along, out] : side === 1 ? [out, along] : side === 2 ? [along, -out] : [-out, along];
      rim.push({ x, z, radius, height: rng.range(...config.rim.height), yaw: rng.range(0, Math.PI * 2) });
    }
  }
  return rim;
}

/** Lays out a level. The same seed always gives the same level. */
export function generateLevel(config: LevelConfig, seed: number): LevelLayout {
  const rng = createRng(seed);
  const layout: LevelLayout = {
    people: [],
    props: [],
    scenery: [],
    mesas: [],
    rim: createRim(config, rng),
    flats: [{ x: config.mothership.x, z: config.mothership.z, radius: config.mothership.dockRadius }],
  };
  const taken: (Vec2 & { r: number })[] = [{ x: config.mothership.x, z: config.mothership.z, r: config.clearRadius }];
  const limit = config.halfSize - EDGE;

  /** Finds a free spot at least `r` away from everything else, or null if it's too crowded. */
  const findSpot = (r: number, near?: Vec2 & { within: number }): Vec2 | null => {
    for (let i = 0; i < TRIES; i++) {
      const p = near
        ? { x: near.x + rng.range(-near.within, near.within), z: near.z + rng.range(-near.within, near.within) }
        : { x: rng.range(-limit, limit), z: rng.range(-limit, limit) };
      if (Math.abs(p.x) > limit || Math.abs(p.z) > limit) continue;
      if (taken.every((t) => dist2d(t, p) >= t.r + r)) return p;
    }
    return null;
  };
  const claim = (p: Vec2, r: number): void => void taken.push({ x: p.x, z: p.z, r });
  const addPerson = (p: Vec2): void => {
    layout.people.push({ ...p, archetype: pickWeighted(rng, config.roster) });
    claim(p, 0.8);
  };

  // Place whole camps first, so they keep their distance from each other...
  const camps: Vec2[] = [];
  for (let i = 0; i < config.camps.count; i++) {
    const c = findSpot(config.camps.radius);
    if (!c) continue;
    camps.push(c);
    claim(c, config.camps.radius);
  }
  // ...then the rock formations, around the camps...
  const campClaims = taken.splice(1);
  const occupied = [...taken];
  taken.push(...campClaims);
  for (const kind of config.mesas) {
    for (let i = 0; i < kind.count; i++) {
      const radius = rng.range(...kind.radius);
      const p = findSpot(radius + kind.gap);
      if (!p) continue;
      layout.mesas.push({ ...p, radius, height: rng.range(...kind.height), yaw: rng.range(0, Math.PI * 2) });
      claim(p, radius + kind.gap);
      // Small things may stand closer to the rock than other rocks do.
      occupied.push({ ...p, r: radius + 1 });
    }
  }
  // ...then free up the camps again and fill them in.
  taken.length = 0;
  taken.push(...occupied);
  for (const c of camps) {
    layout.flats.push({ ...c, radius: config.camps.radius });
    layout.scenery.push({ ...c, kind: 'campfire', yaw: 0, scale: 1 });
    claim(c, 1);
    const spin = rng.range(0, Math.PI * 2);
    for (const a of [spin, spin + 1.9]) {
      const p = { x: c.x + Math.sin(a) * 5.5, z: c.z + Math.cos(a) * 5.5 };
      layout.scenery.push({ ...p, kind: 'tent', yaw: a, scale: 1 });
      claim(p, 2.4);
    }
    const v = spin - 1.9;
    const van = { x: c.x + Math.sin(v) * 6.2, z: c.z + Math.cos(v) * 6.2 };
    layout.scenery.push({ ...van, kind: 'camperVan', yaw: v + Math.PI / 2, scale: 1 }); // side-on to the fire
    claim(van, 2.8);
    const people = rng.int(...config.camps.people);
    for (let i = 0; i < people; i++) {
      const p = findSpot(0.8, { ...c, within: config.camps.radius * 0.8 });
      if (p) addPerson(p);
    }
  }
  for (let i = 0; i < config.strays; i++) {
    const p = findSpot(2);
    if (p) addPerson(p);
  }
  for (const prop of ['cargoBox', 'crate'] as const) {
    for (let i = 0; i < config.crates[prop]; i++) {
      const p = findSpot(2.5);
      if (!p) continue;
      layout.props.push({ ...p, prop, yaw: rng.range(0, Math.PI) });
      claim(p, 2.5);
    }
  }
  for (const kind of ['rock', 'cactus'] as const) {
    for (let i = 0; i < config.scenery[kind]; i++) {
      const p = findSpot(1.5);
      if (!p) continue;
      layout.scenery.push({ ...p, kind, yaw: rng.range(0, Math.PI * 2), scale: rng.range(0.7, 1.4) });
      claim(p, 1.5);
    }
  }
  return layout;
}
