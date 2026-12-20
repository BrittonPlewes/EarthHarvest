import type { CountrysideConfig, CropId, FarmConfig, Roster, TownConfig } from '../config/countryside';
import { CROPS, FARM, FARMYARD, TOWN } from '../config/countryside';
import { OBSTACLES, type PropId, type SceneryKind } from '../config/props';
import { dist2d, type Vec2 } from '../core/math';
import type { Rng } from '../core/rng';
import type { LevelLayout, SceneryItem } from './generateLevel';
import { nearestOnRoad, roadGap, type Road } from './road';
import { pickWeighted } from './roster';

/** A rectangle of crops. Its rows run forward, the way it faces. */
export interface Field extends Vec2 {
  yaw: number;
  width: number;
  length: number;
  crop: CropId;
}

type Claim = Vec2 & { r: number };

/** What the level generator offers to those who fill in a part of the map. */
export interface Site {
  layout: LevelLayout;
  rng: Rng;
  road: Road;
  /** Furthest from the middle that anything may stand, on both axes. */
  limit: number;
  mothership: Vec2 & { dockRadius: number };
  /** Everything placed so far. */
  taken: readonly Claim[];
  claim: (p: Vec2, r: number) => void;
  /** Takes back a claim, to let things in. */
  unclaim: (p: Vec2, r: number) => void;
  /** A free spot at least `r` from everything else, or null. */
  findSpot: (r: number, near?: Vec2 & { within: number }) => Vec2 | null;
  addPerson: (p: Vec2, roster: Roster) => void;
}

/** Where animals start in a paddock, as shares of its half size, and the room they keep to the fence. */
const PEN_SPOTS = [[-0.6, -0.4], [0.6, -0.4], [0, 0.1], [-0.6, 0.5], [0.6, 0.5]] as const;
const PEN_MARGIN = 1.7;

/** Turns a spot given as "right" and "forward" into a place on the map. */
const placer =
  (c: Vec2, yaw: number) =>
  (right: number, forward: number): Vec2 => ({
    x: c.x + Math.cos(yaw) * right + Math.sin(yaw) * forward,
    z: c.z - Math.sin(yaw) * right + Math.cos(yaw) * forward,
  });

/** Free space a piece of scenery needs around its middle. */
function roomFor(kind: SceneryKind): number {
  const shape = OBSTACLES[kind];
  return ('radius' in shape ? shape.radius : Math.max(shape.halfWidth, shape.halfLength)) + 0.8;
}

function add({ layout, claim }: Site, p: Vec2, kind: SceneryKind, yaw: number): SceneryItem {
  const item: SceneryItem = { x: p.x, z: p.z, kind, yaw, scale: 1 };
  layout.scenery.push(item);
  claim(p, roomFor(kind));
  return item;
}

function addProps({ layout, rng, claim, findSpot }: Site, prop: PropId, count: number, around: Vec2 & { within: number }): void {
  for (let i = 0; i < count; i++) {
    const p = findSpot(1.6, around);
    if (!p) continue;
    layout.props.push({ ...p, prop, yaw: rng.range(0, Math.PI) });
    claim(p, 1.6);
  }
}

/** Houses on both sides of a stretch of road. */
function placeTown(site: Site, town: TownConfig): (() => void) | null {
  const { layout, rng, road, limit, mothership, taken, claim } = site;
  const { points } = road;
  // The stretch of road with the most room around it that isn't at the edge, near the mothership, or around a road sign.
  const fits = points
    .map((p, i) => ({ p, i }))
    .filter(({ p }) => Math.max(Math.abs(p.x), Math.abs(p.z)) < limit - TOWN.radius && dist2d(p, mothership) > TOWN.radius + mothership.dockRadius + 8 && taken.every((t) => dist2d(p, t) > t.r + TOWN.radius - TOWN.overlap));
  if (fits.length === 0) return null;
  const { p: center, i: middle } = fits[rng.int(0, fits.length - 1)]!;
  const before = points[middle - 1]!;
  const after = points[middle + 1]!;
  const heading = Math.atan2(after.x - before.x, after.z - before.z);
  layout.flats.push({ ...center, radius: TOWN.radius });

  for (const { kind, along, side, back } of TOWN.buildings) {
    const on = placer(center, heading)(0, along);
    const { point } = nearestOnRoad(road, on); // follows the curve of the road
    const yaw = heading - (side * Math.PI) / 2;
    const spot = placer(point, heading)(side * (road.halfWidth + back), 0);
    add(site, spot, kind, yaw);
  }
  // Keeps farms and fields at a distance. The people come once those are placed.
  const reach: Claim[] = [-18, 0, 18].map((along) => ({ ...placer(center, heading)(0, along), r: 22 }));
  for (const c of reach) claim(c, c.r);
  return () => {
    for (const c of reach) site.unclaim(c, c.r);
    const around = { ...center, within: TOWN.radius * 0.85 };
    addProps(site, 'cargoBox', town.cargoBoxes, around);
    const people = rng.int(...town.people);
    for (let i = 0; i < people; i++) {
      const p = site.findSpot(0.8, around);
      if (p) site.addPerson(p, town.roster);
    }
  };
}

/** A dirt track from a farmyard to the road, or null if something is in the way. */
function planLane({ rng, road, taken, mothership }: Site, farm: Vec2): Vec2[] | null {
  const { point, distance } = nearestOnRoad(road, farm);
  const toRoad = { x: (point.x - farm.x) / distance, z: (point.z - farm.z) / distance };
  const bend = rng.range(-FARM.laneBend, FARM.laneBend);
  const lane: Vec2[] = [];
  const steps = Math.ceil(distance / FARM.laneStep);
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const aside = Math.sin(t * Math.PI) ** 2 * Math.min(1, distance / 60) * bend;
    const p = { x: farm.x + toRoad.x * distance * t + toRoad.z * aside, z: farm.z + toRoad.z * distance * t - toRoad.x * aside };
    if (taken.some((c) => dist2d(c, p) < c.r + FARM.laneRoom) || dist2d(p, mothership) < mothership.dockRadius + 4) return null;
    lane.push(p);
  }
  return lane;
}

/** Picks a spot for a farm that can be reached from the road. */
function planFarm(site: Site): (Vec2 & { yaw: number }) | null {
  const { layout, road, claim, findSpot } = site;
  for (let i = 0; i < FARM.spotTries; i++) {
    const c = findSpot(FARM.radius + 2);
    const lane = c && planLane(site, c);
    if (!lane) continue;
    claim(c, FARM.radius);
    // The part inside the yard is already claimed.
    for (const p of lane) if (dist2d(p, c) > FARM.radius) claim(p, FARM.laneRoom);
    layout.lanes.push(lane);
    layout.flats.push({ ...c, radius: FARM.radius });
    const { point } = nearestOnRoad(road, c);
    return { ...c, yaw: Math.atan2(point.x - c.x, point.z - c.z) };
  }
  return null;
}

/** Field directions come in these steps, because they are stored in the pixels of a texture. */
export const YAW_STEPS = 255;

function placeFields(site: Site, farm: Vec2 & { yaw: number }, config: FarmConfig): void {
  const { layout, rng, road, limit, taken, claim, addPerson } = site;
  const turn = ((farm.yaw % Math.PI) + Math.PI) % Math.PI;
  const yaw = ((Math.round((turn / Math.PI) * YAW_STEPS) % YAW_STEPS) / YAW_STEPS) * Math.PI;
  const beside = placer(farm, yaw);
  let left = config.fields;
  for (let i = 0; i < FARM.fieldTries && left > 0; i++) {
    const side = rng.int(0, 3);
    const shift = rng.range(-FARM.fieldShift, FARM.fieldShift);
    const width = rng.range(...FARM.fieldSize);
    const length = rng.range(...FARM.fieldSize);
    const out = FARM.radius + FARM.fieldGap;
    const middle =
      side === 0 ? beside(out + width / 2, shift)
      : side === 1 ? beside(-out - width / 2, shift)
      : side === 2 ? beside(shift, out + length / 2)
      : beside(shift, -out - length / 2);
    const inField = placer(middle, yaw);
    // Covered in circles, so it can be compared with everything else.
    const cover: Vec2[] = [];
    const [across, down] = [Math.ceil(width / 7), Math.ceil(length / 7)];
    for (let a = 0; a < across; a++) {
      for (let b = 0; b < down; b++) cover.push(inField(((a + 0.5) / across - 0.5) * width, ((b + 0.5) / down - 0.5) * length));
    }
    const r = 4.5;
    const free = cover.every(
      (p) => Math.max(Math.abs(p.x), Math.abs(p.z)) < limit - r && roadGap(road, p) > r + 1 && taken.every((t) => dist2d(t, p) >= t.r + r),
    );
    if (!free) continue;
    left--;
    for (const p of cover) claim(p, r);
    const crops = Object.keys(CROPS) as CropId[];
    layout.fields.push({ ...middle, yaw, width, length, crop: crops[rng.int(0, crops.length - 1)]! });
    if (rng.next() < config.workerChance) addPerson(inField(rng.range(-0.3, 0.3) * width, rng.range(-0.3, 0.3) * length), config.roster);
  }
}

function fillFarm(site: Site, farm: Vec2 & { yaw: number }, config: FarmConfig): void {
  const { layout, rng, claim } = site;
  site.unclaim(farm, FARM.radius);
  const spot = placer(farm, farm.yaw);
  // The other way around on some farms.
  const flip = rng.next() < 0.5 ? -1 : 1;
  for (const { kind, right, forward, turn = 0 } of FARMYARD.items) add(site, spot(right * flip, forward), kind, farm.yaw + turn * flip);

  const { right, forward, across, down, segment } = FARMYARD.paddock;
  const [halfWidth, halfLength] = [(across * segment) / 2, (down * segment) / 2];
  const post = (r: number, f: number, turn: number): void => void add(site, spot((right + r) * flip, forward + f), 'fence', farm.yaw + turn);
  for (let i = 0; i < across; i++) {
    const r = (i + 0.5) * segment - halfWidth;
    post(r, -halfLength, 0);
    if (i !== 1) post(r, halfLength, 0); // the gate
  }
  for (let i = 0; i < down; i++) {
    const f = (i + 0.5) * segment - halfLength;
    for (const side of [-1, 1]) post(side * halfWidth, f, Math.PI / 2);
  }
  if (rng.next() < config.pickupChance) {
    const p = spot(FARMYARD.pickup.right * flip, FARMYARD.pickup.forward);
    layout.vehicles.push({ ...p, def: 'farmTruck', yaw: farm.yaw + 0.3 });
    claim(p, 3);
  }
  const around = { x: farm.x, z: farm.z, within: FARM.radius * 0.75 };
  addProps(site, 'hayBale', config.hayBales, around);
  const people = rng.int(...config.people);
  const stops = FARMYARD.round.map((s) => spot(s.right * flip, s.forward));
  /** Each starts at another stop, so they don't walk in a line. */
  const addPatrol = (archetype: string, index: number): void => {
    const next = Math.round((index * stops.length) / (config.patrols + config.guards)) % stops.length;
    layout.people.push({ ...stops[next]!, archetype, route: { stops, next } });
    claim(stops[next]!, 0.8);
  };
  for (let i = 0; i < config.guards; i++) addPatrol('armedFarmer', i);
  for (let i = 0; i < people; i++) {
    if (i < config.patrols) {
      addPatrol(pickWeighted(rng, config.roster), config.guards + i);
      continue;
    }
    const p = site.findSpot(0.8, around);
    if (p) site.addPerson(p, config.roster);
  }

  // Livestock in the paddock, and chickens all over the yard.
  const animal = pickWeighted(rng, config.livestock);
  const pen = { ...spot(right * flip, forward), roam: Math.min(halfWidth, halfLength) - PEN_MARGIN };
  for (const [r, f] of PEN_SPOTS) layout.people.push({ ...spot(right * flip + r * halfWidth, forward + f * halfLength), archetype: animal, pen });
  const coop = spot(FARMYARD.chickens.right * flip, FARMYARD.chickens.forward);
  const chickens = rng.int(...config.chickens);
  for (let i = 0; i < chickens; i++) {
    const p = site.findSpot(0.5, { ...coop, within: FARMYARD.chickens.roam });
    if (p) layout.people.push({ ...p, archetype: 'chicken', pen: { ...coop, roam: FARMYARD.chickens.roam } });
  }
}

/** Animals in an open meadow. Keeps the space free, and returns a function that fills it in later. */
function placeHerd(site: Site, { size, radius, roster, watchChance, watcher }: CountrysideConfig['herds']): (() => void) | null {
  const { layout, rng, findSpot, claim } = site;
  const c = findSpot(radius);
  if (!c) return null;
  claim(c, radius);
  return () => {
    site.unclaim(c, radius);
    const around = { ...c, within: radius * 0.8 };
    const animal = pickWeighted(rng, roster);
    const count = rng.int(...size);
    for (let i = 0; i < count; i++) {
      const p = findSpot(1.4, around);
      if (!p) continue;
      layout.people.push({ ...p, archetype: animal, pen: { ...c, roam: radius * 0.8 } });
      claim(p, 1.4);
    }
    const p = rng.next() < watchChance ? findSpot(0.8, around) : null;
    if (p) layout.people.push({ ...p, archetype: watcher });
  };
}

/**
 * Fills in a town, then farms with their tracks and fields. Returns what is left for later:
 * the parts inside places that keep everyone else out.
 */
export function placeCountryside(site: Site, config: CountrysideConfig): () => void {
  const peopleTown = placeTown(site, config.town);
  const farms: (Vec2 & { yaw: number })[] = [];
  for (let i = 0; i < config.farms.count; i++) {
    const farm = planFarm(site);
    if (farm) farms.push(farm);
  }
  for (const farm of farms) placeFields(site, farm, config.farms);
  const herds = Array.from({ length: config.herds.count }, () => placeHerd(site, config.herds));
  return () => {
    peopleTown?.();
    for (const farm of farms) fillFarm(site, farm, config.farms);
    for (const fill of herds) fill?.();
  };
}

/** Clumps of trees in whatever space is left. */
export function placeGroves({ layout, rng, findSpot, claim }: Site, { groves }: CountrysideConfig): void {
  for (let i = 0; i < groves.count; i++) {
    const c = findSpot(5);
    if (!c) continue;
    const kind: SceneryKind = rng.next() < groves.pineShare ? 'pine' : 'oak';
    const trees = rng.int(...groves.trees);
    for (let k = 0; k < trees; k++) {
      const p = findSpot(2.2, { ...c, within: groves.spread });
      if (!p) continue;
      layout.scenery.push({ ...p, kind, yaw: rng.range(0, Math.PI * 2), scale: rng.range(0.8, 1.25) });
      claim(p, 2.2);
    }
  }
}
