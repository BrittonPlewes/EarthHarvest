import { FESTIVAL, type FestivalConfig } from '../config/festival';
import type { Roster } from '../config/level';
import type { SceneryKind } from '../config/props';
import type { Vec2 } from '../core/math';
import type { Rng } from '../core/rng';
import type { LevelLayout } from './generateLevel';
import { pickWeighted } from './roster';

export interface FestivalSite {
  layout: LevelLayout;
  rng: Rng;
  /** How far from the middle anything may stand. */
  limit: number;
  findSpot: (r: number, near?: Vec2 & { within: number }) => Vec2 | null;
  claim: (p: Vec2, r: number) => void;
}

const { PI, sin, cos } = Math;

/** Kinds that stand side-on to the middle, like a van parked beside a fire. */
const SIDE_ON = new Set<SceneryKind>(['trailer', 'flowerVan', 'camperVan']);

/**
 * A circle of tents and trailers around a dance stage on a dry lakebed, with the effigy burning behind the stage.
 * The ring is open toward the camera, so the stage can be seen. Returns false if there was no room for it.
 */
export function placeFestival({ layout, rng, limit, findSpot, claim }: FestivalSite, config: FestivalConfig): boolean {
  // The whole ring has to be on the map.
  const inside = (p: Vec2 | null): p is Vec2 => p !== null && Math.max(Math.abs(p.x), Math.abs(p.z)) <= limit - config.ring - 3;
  let center: Vec2 | null = null;
  for (let i = 0; i < 40 && !inside(center); i++) center = findSpot(i < 20 ? config.ring + 6 : config.ring + 2);
  if (!inside(center)) return false;
  layout.playa = { ...center, radius: config.playa };
  // First, so that anything else that needs level ground still gets its own height.
  layout.flats.unshift({ ...center, radius: config.playa * 0.8 });
  const at = (a: number, r: number): Vec2 => ({ x: center.x + sin(a) * r, z: center.z + cos(a) * r });
  const add = (p: Vec2, kind: SceneryKind, yaw: number, room: number): void => {
    layout.scenery.push({ ...p, kind, yaw, scale: 1 });
    claim(p, room);
  };
  const addPerson = (p: Vec2, roster: Roster, pen: Vec2 & { roam: number }): void => {
    layout.people.push({ ...p, archetype: pickWeighted(rng, roster), pen });
    claim(p, 0.8);
  };

  // The stage faces the open side of the ring, and the effigy stands behind it.
  add(center, 'stage', 0, FESTIVAL.room.stage);
  add(at(PI, config.effigy), 'effigy', 0, FESTIVAL.room.effigy);
  for (const { prop, right, forward } of FESTIVAL.tanks) {
    const p = { x: center.x + right, z: center.z + forward };
    layout.props.push({ ...p, prop, yaw: rng.range(0, PI) });
    claim(p, 1.5);
  }

  // The ring, all the way round but for the gate.
  const spacing = (PI * 2 - config.gate) / config.camps;
  const homes: Vec2[] = [];
  for (let i = 0; i < config.camps; i++) {
    const a = config.gate / 2 + spacing * (i + 0.5) + rng.range(-0.2, 0.2) * spacing;
    const kind = pickWeighted(rng, config.dwellings.map((d) => ({ archetype: d.kind, weight: d.weight }))) as SceneryKind;
    const p = at(a, config.ring + rng.range(-1.5, 1.5));
    // Doors face the stage.
    add(p, kind, SIDE_ON.has(kind) ? a + PI / 2 : a, FESTIVAL.room.dwelling);
    homes.push(p);
  }
  const fires: Vec2[] = [];
  for (let i = 0; i < config.fires; i++) {
    const a = config.gate / 2 + ((i + rng.range(0.3, 0.7)) / config.fires) * (PI * 2 - config.gate);
    const p = at(a, config.ring - 6);
    add(p, 'campfire', 0, FESTIVAL.room.fire);
    fires.push(p);
  }

  // Dancers in front of the stage, and the rest around the camps.
  const floor = { x: center.x, z: center.z + FESTIVAL.room.stage + config.danceFloor / 2 - 1 };
  const dancers = rng.int(...config.dancers);
  for (let i = 0; i < dancers; i++) {
    const p = findSpot(0.8, { ...floor, within: config.danceFloor / 2 });
    if (p) addPerson(p, config.roster, { ...floor, roam: config.danceFloor * 0.6 });
  }
  const campers = rng.int(...config.campers);
  for (let i = 0; i < campers; i++) {
    const home = i % 2 === 0 ? fires[i % fires.length] : homes[Math.floor(rng.next() * homes.length)];
    if (!home) continue;
    const p = findSpot(0.8, { ...home, within: 4 });
    if (p) addPerson(p, config.roster, { ...home, roam: 5 });
  }
  // Nothing else goes inside the ring.
  claim(center, config.ring + 4);
  return true;
}
