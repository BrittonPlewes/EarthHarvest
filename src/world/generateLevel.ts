import type { CampKind, LevelConfig, Roster } from '../config/level';
import type { PropId, SceneryKind } from '../config/props';
import { ROAD, type RoadConfig } from '../config/road';
import { dist2d, type Vec2 } from '../core/math';
import { createRng, type Rng } from '../core/rng';
import { BROADSIDE, FORMATIONS, TERRAIN } from '../config/terrain';
import { placeCountryside, placeGroves, type Field, type Site } from './countryside';
import type { FindId } from '../config/finds';
import { placeSpecials } from './specials';
import { JOURNEY } from '../config/journey';
import { hullSpot, planJourney, type Journey } from './journey';
import { createRoad, roadGap, type Road } from './road';
import { pickWeighted } from './roster';
import { placeCity } from './city';
import { placeFestival } from './festival';
import { placeRodeo, type RodeoLayout } from './rodeo';
import type { ProtestLayout } from './protest';
import { placeContainment, type ContainmentLayout } from './containment';
import { placeTribute, type TributeLayout } from './tribute';
import { planStreets, streetGap, type Streets } from './streets';
import type { Flat, FormationSpot, MesaSpot } from './terrain';

export interface SceneryItem extends Vec2 {
  kind: SceneryKind;
  yaw: number;
  scale: number;
}
export interface LevelLayout {
  people: (Vec2 & {
    archetype: string;
    /** Keeps them close to a spot other than where they start. */
    pen?: Vec2 & { roam: number };
    /** Stops of a round they walk, and which one comes first. */
    route?: { stops: readonly Vec2[]; next: number; once?: boolean };
    /** Where they turn to face when standing about. */
    faces?: Vec2;
    /** Which cell of the mothership they are kept in. */
    cell?: number;
  })[];
  props: (Vec2 & { prop: PropId; yaw: number })[];
  scenery: SceneryItem[];
  /** People who start the night inside a piece of scenery. */
  indoors: { archetype: string; scenery: SceneryItem }[];
  /** Parked vehicles. */
  vehicles: (Vec2 & { def: string; yaw: number })[];
  /** Where meteorites came down. */
  craters: Vec2[];
  /** Things hidden inside buildings, until those are wrecked. */
  secrets: { scenery: SceneryItem; prop: PropId }[];
  mesas: FormationSpot[];
  rim: MesaSpot[];
  road: Road | null;
  /** The grid of a city. The road is one of its streets. */
  streets: Streets | null;
  /** Buildings outside the map, which are only there to be seen. */
  backdrop: SceneryItem[];
  /** What covers the ground inside the blocks of a city. */
  lots: Lot[];
  /** Where the ship comes in and leaves, if the night is part of a trip. */
  journey: Journey | null;
  /** Dirt tracks. */
  lanes: Vec2[][];
  fields: Field[];
  /** Places that need level ground. */
  flats: Flat[];
  /** A dry lakebed, where no rock or cactus stands. */
  playa: (Vec2 & { radius: number }) | null;
  /** A rodeo's ring and stands. */
  rodeo: RodeoLayout | null;
  /** A protest's stage and park. */
  protest: ProtestLayout | null;
  /** The deck of the mothership. */
  containment: ContainmentLayout | null;
  tribute: TributeLayout | null;
}

const EDGE = 6;
const TRIES = 60;
/** Room left between the road and the things beside it. */
const ROADSIDE = 1;

/** A wall of cliffs just outside the playable area, close enough together to leave no gaps, except where the road leaves. */
function createRim(config: LevelConfig, road: Road | null, rng: Rng): MesaSpot[] {
  const rim: MesaSpot[] = [];
  if (!config.rim) return rim;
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
  return rim.filter((r) => roadGap(road, r) > r.radius + ROADSIDE);
}

/** Long things at a stop are kept clear by a row of circles of this radius. */
const ROOM = 2.6;
/** One thing at a stop. Forward is toward the road. `room` places its circles around its middle. */
interface StopItem {
  kind: SceneryKind;
  right: number;
  forward: number;
  turn?: number;
  room: [right: number, forward: number][];
}
interface Stop extends Vec2 {
  yaw: number;
  radius: number;
  layout: readonly StopItem[];
  people: number;
  cargoBoxes: number;
  roster: Roster;
  /** How many people sit in the diner, if there is one. */
  indoors: number;
  pickup: boolean;
}
const TRUCK_ROOM: StopItem['room'] = [[0, -4.5], [0, 0], [0, 4.5]];
const TRUCK_STOP: readonly StopItem[] = [
  { kind: 'diner', right: 6.5, forward: -6, room: [[-3.5, 0], [0, 0], [3.5, 0]] },
  { kind: 'fuelPump', right: 4.5, forward: 6, room: [[0, 0]] },
  { kind: 'fuelPump', right: 8.5, forward: 6, room: [[0, 0]] },
  { kind: 'donutSign', right: 13.5, forward: 4, room: [[0, 0]] },
  { kind: 'truck', right: -4, forward: -1, room: TRUCK_ROOM },
  { kind: 'truck', right: -8.7, forward: -2, room: TRUCK_ROOM },
  { kind: 'truck', right: -13.4, forward: -1, room: TRUCK_ROOM },
  // Tall lamps around the edge, with their arms over the lot.
  { kind: 'lampPost', right: -10, forward: 10, turn: Math.PI, room: [[0, 0]] },
  { kind: 'lampPost', right: 1, forward: 10.5, turn: Math.PI, room: [[0, 0]] },
  { kind: 'lampPost', right: 12, forward: 10, turn: Math.PI, room: [[0, 0]] },
  { kind: 'lampPost', right: -9, forward: -11.5, room: [[0, 0]] },
  { kind: 'lampPost', right: 12.5, forward: -11, room: [[0, 0]] },
];
/** Beside the diner, a short run from its door. */
const PICKUP = { right: 14.3, forward: -5 };
/** Parked along the road, rather than facing it. */
const LAY_BY: readonly StopItem[] = [
  { kind: 'truck', right: 0, forward: 2, turn: Math.PI / 2, room: [[-4.5, 0], [0, 0], [4.5, 0]] },
];
const LAY_BY_RADIUS = 8;
/** Space between one stop and the next. */
const STOP_GAP = 15;

/** Picks places along the road for a truck stop and some parked trucks. */
function planStops(level: LevelConfig, config: RoadConfig, road: Road, rng: Rng, taken: readonly (Vec2 & { r: number })[]): Stop[] {
  const stops: Stop[] = [];
  type Extras = Pick<Stop, 'cargoBoxes' | 'indoors' | 'pickup'>;
  const add = (radius: number, layout: readonly StopItem[], people: [number, number], extras: Extras): void => {
    for (let i = 0; i < TRIES; i++) {
      const n = rng.int(1, road.points.length - 2);
      const a = road.points[n - 1]!;
      const on = road.points[n]!;
      const b = road.points[n + 1]!;
      const length = dist2d(a, b);
      const side = rng.next() < 0.5 ? 1 : -1;
      const toRoad = { x: ((b.z - a.z) / length) * side, z: ((a.x - b.x) / length) * side };
      const back = road.halfWidth + radius - 4;
      const at = { x: on.x - toRoad.x * back, z: on.z - toRoad.z * back };
      const limit = level.halfSize - EDGE - radius;
      if (Math.abs(at.x) > limit || Math.abs(at.z) > limit) continue;
      if (taken.some((t) => dist2d(t, at) < t.r + radius)) continue;
      if (stops.some((s) => dist2d(s, at) < s.radius + radius + STOP_GAP)) continue;
      const yaw = Math.atan2(toRoad.x, toRoad.z);
      stops.push({ ...at, yaw, radius, layout, people: rng.int(...people), ...extras, roster: config.roster });
      return;
    }
  };
  if (config.truckStop) {
    const { radius, people, indoors, pickupChance, cargoBoxes } = config.truckStop;
    add(radius, TRUCK_STOP, people, { cargoBoxes, indoors: rng.int(...indoors), pickup: rng.next() < pickupChance });
  }
  for (let i = 0; i < config.layBys.count; i++) add(LAY_BY_RADIUS, LAY_BY, config.layBys.people, { cargoBoxes: 0, indoors: 0, pickup: false });
  return stops;
}

export interface Lot {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  cover: 'grass' | 'paving' | 'asphalt';
}

/** The avenue of a city, from the bottom of the map to the top. */
const straightRoad = ({ avenue }: Streets, reach: number): Road => ({
  halfWidth: avenue.halfWidth,
  points: Array.from({ length: Math.ceil((reach * 2) / ROAD.step) + 1 }, (_, i) => ({ x: avenue.at, z: reach - i * ROAD.step })),
});

/** Lays out a level. The same seed always gives the same level. */
export function generateLevel(config: LevelConfig, seed: number, found: readonly FindId[] = []): LevelLayout {
  const rng = createRng(seed);
  const reach = config.halfSize + TERRAIN.margin;
  const streets = config.city ? planStreets(config.mothership, reach, rng) : null;
  const road = streets ? straightRoad(streets, reach) : config.road && createRoad(config.road, reach, config.mothership, rng);
  const layout: LevelLayout = {
    people: [],
    props: [],
    scenery: [],
    indoors: [],
    vehicles: [],
    craters: [],
    secrets: [],
    mesas: [],
    rim: createRim(config, road, rng),
    road,
    streets,
    backdrop: [],
    lots: [],
    journey: road && config.journey ? planJourney(road, config) : null,
    lanes: [],
    fields: [],
    flats: [{ x: config.mothership.x, z: config.mothership.z, radius: config.mothership.dockRadius }],
    playa: null,
    rodeo: null,
    protest: null,
    containment: null,
    tribute: null,
  };
  /** Whether a spot of `r` would stand on the lakebed. */
  const onPlaya = (p: Vec2, r: number): boolean => layout.playa !== null && dist2d(layout.playa, p) < layout.playa.radius + r;
  const taken: (Vec2 & { r: number })[] = [{ x: config.mothership.x, z: config.mothership.z, r: config.clearRadius }];
  if (layout.journey) {
    const { start, exit, sign } = layout.journey;
    for (const p of [start, exit]) taken.push({ x: p.x, z: p.z, r: JOURNEY.room });
    taken.push({ x: sign.x, z: sign.z, r: JOURNEY.sign.room });
    taken.push({ ...hullSpot(config.mothership), r: JOURNEY.hull.room });
  }
  const limit = config.halfSize - EDGE;

  /** Finds a free spot at least `r` away from everything else, or null if it's too crowded. */
  const findSpot = (r: number, near?: Vec2 & { within: number }): Vec2 | null => {
    for (let i = 0; i < TRIES; i++) {
      const p = near
        ? { x: near.x + rng.range(-near.within, near.within), z: near.z + rng.range(-near.within, near.within) }
        : { x: rng.range(-limit, limit), z: rng.range(-limit, limit) };
      if (Math.abs(p.x) > limit || Math.abs(p.z) > limit) continue;
      if ((streets ? streetGap(streets, p) : roadGap(road, p)) < r + ROADSIDE) continue;
      if (taken.every((t) => dist2d(t, p) >= t.r + r)) return p;
    }
    return null;
  };
  const claim = (p: Vec2, r: number): void => void taken.push({ x: p.x, z: p.z, r });
  const unclaim = (p: Vec2, r: number): void => {
    const i = taken.findIndex((t) => t.x === p.x && t.z === p.z && t.r === r);
    if (i >= 0) taken.splice(i, 1);
  };
  const addPerson = (p: Vec2, roster: Roster): void => {
    layout.people.push({ ...p, archetype: pickWeighted(rng, roster) });
    claim(p, 0.8);
  };

  if (streets && config.city) placeCity({ layout, rng, streets, halfSize: config.halfSize, limit, mothership: config.mothership, claim, findSpot, addPerson }, config.city);
  const site: Site | null = road && { layout, rng, road, limit, mothership: config.mothership, taken, claim, unclaim, findSpot, addPerson };
  const fillCountryside = site && config.countryside ? placeCountryside(site, config.countryside) : null;
  if (config.festival) placeFestival({ layout, rng, limit, findSpot, claim }, config.festival);
  if (config.rodeo) placeRodeo({ layout, rng, limit, findSpot, claim }, config.rodeo);
  if (config.containment) layout.containment = placeContainment({ layout, rng }, config.containment);
  if (config.tribute) layout.tribute = placeTribute({ layout, rng }, config.tribute);
  /** Everything up to here keeps its place. */
  const settled = taken.length;
  // Place whole camps first, so they keep their distance from each other...
  const stops = road && config.road ? planStops(config, config.road, road, rng, taken) : [];
  for (const s of stops) claim(s, s.radius);
  const camps: (Vec2 & { kind: CampKind })[] = [];
  for (const kind of config.camps) {
    for (let i = 0; i < kind.count; i++) {
      const c = findSpot(kind.radius);
      if (!c) continue;
      camps.push({ ...c, kind });
      claim(c, kind.radius);
    }
  }
  // ...then the rock formations, around the camps...
  const campClaims = taken.splice(settled);
  const occupied = [...taken];
  taken.push(...campClaims);
  for (const kind of config.mesas) {
    for (let i = 0; i < kind.count; i++) {
      const radius = rng.range(...kind.radius);
      const p = findSpot(radius + kind.gap);
      if (!p || onPlaya(p, radius)) continue;
      const { formation } = kind;
      const turn = rng.range(-1, 1);
      const single = formation !== 'arch' && FORMATIONS[formation].length === 1;
      const yaw = single ? turn * Math.PI : BROADSIDE.yaw + turn * BROADSIDE.spread;
      layout.mesas.push({ ...p, formation, radius, height: rng.range(...kind.height), yaw });
      if (formation === 'arch') layout.flats.push({ ...p, radius }); // so there is the same room everywhere underneath
      claim(p, radius + kind.gap);
      // Small things may stand closer to the rock than other rocks do.
      occupied.push({ ...p, r: radius + 1 });
    }
  }
  // ...then free up the camps again and fill them in.
  taken.length = 0;
  taken.push(...occupied);
  fillCountryside?.();
  for (const s of stops) {
    layout.flats.push({ x: s.x, z: s.z, radius: s.radius });
    const place = (right: number, forward: number): Vec2 => ({
      x: s.x + Math.cos(s.yaw) * right + Math.sin(s.yaw) * forward,
      z: s.z - Math.sin(s.yaw) * right + Math.cos(s.yaw) * forward,
    });
    for (const { kind, right, forward, turn = 0, room } of s.layout) {
      const item: SceneryItem = { ...place(right, forward), kind, yaw: s.yaw + turn, scale: 1 };
      layout.scenery.push(item);
      if (kind === 'diner') {
        for (let i = 0; i < s.indoors; i++) layout.indoors.push({ archetype: pickWeighted(rng, s.roster), scenery: item });
      }
      for (const [r, f] of room) claim(place(right + r, forward + f), ROOM);
    }
    if (s.pickup) {
      const p = place(PICKUP.right, PICKUP.forward);
      layout.vehicles.push({ ...p, def: 'pickup', yaw: s.yaw });
      claim(p, 3);
    }
    const around = { x: s.x, z: s.z, within: s.radius * 0.7 };
    for (let i = 0; i < s.cargoBoxes; i++) {
      const p = findSpot(1.8, around);
      if (!p) continue;
      layout.props.push({ ...p, prop: 'cargoBox', yaw: rng.range(0, Math.PI) });
      claim(p, 1.8);
    }
    for (let i = 0; i < s.people; i++) {
      const p = findSpot(0.8, around);
      if (p) addPerson(p, s.roster);
    }
  }
  for (const { kind, ...c } of camps) {
    layout.flats.push({ ...c, radius: kind.radius });
    layout.scenery.push({ ...c, kind: 'campfire', yaw: 0, scale: 1 });
    claim(c, 1);
    const spin = rng.range(0, Math.PI * 2);
    for (const a of [spin, spin + 1.9]) {
      const p = { x: c.x + Math.sin(a) * 5.5, z: c.z + Math.cos(a) * 5.5 };
      layout.scenery.push({ ...p, kind: kind.tent, yaw: a, scale: 1 });
      claim(p, 2.4);
    }
    const v = spin - 1.9;
    const van = { x: c.x + Math.sin(v) * 6.2, z: c.z + Math.cos(v) * 6.2 };
    layout.scenery.push({ ...van, kind: kind.van, yaw: v + Math.PI / 2, scale: 1 }); // side-on to the fire
    claim(van, 2.8);
    const people = rng.int(...kind.people);
    for (let i = 0; i < people; i++) {
      const p = findSpot(0.8, { ...c, within: kind.radius * 0.8 });
      if (p) addPerson(p, kind.roster);
    }
  }
  if (site && config.countryside) placeGroves(site, config.countryside);
  for (let i = 0; i < config.strays; i++) {
    const p = findSpot(2);
    if (p) addPerson(p, config.roster);
  }
  for (const prop of ['cargoBox', 'crate'] as const) {
    for (let i = 0; i < config.crates[prop]; i++) {
      const p = findSpot(2.5);
      if (!p) continue;
      layout.props.push({ ...p, prop, yaw: rng.range(0, Math.PI) });
      claim(p, 2.5);
    }
  }
  for (const [kind, count] of Object.entries(config.scenery) as [SceneryKind, number][]) {
    for (let i = 0; i < count; i++) {
      const p = findSpot(1.5);
      if (!p || onPlaya(p, 1.5)) continue;
      layout.scenery.push({ ...p, kind, yaw: rng.range(0, Math.PI * 2), scale: rng.range(0.7, 1.4) });
      claim(p, 1.5);
    }
  }
  placeSpecials({ layout, rng, claim, findSpot }, config.specials, found);
  return layout;
}
