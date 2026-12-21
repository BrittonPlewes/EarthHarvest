import { CITY, HIGH_RISE, LOW_RISE, OPEN_LATE, STREETS, type BlockUse, type CityConfig } from '../config/city';
import { JOURNEY } from '../config/journey';
import type { Roster } from '../config/level';
import { OBSTACLES, type SceneryKind } from '../config/props';
import { dist2d, type Vec2 } from '../core/math';
import type { Rng } from '../core/rng';
import type { LevelLayout, SceneryItem } from './generateLevel';
import { pickWeighted } from './roster';
import { clearMarch, pickRallyBlock, placeProtest } from './protest';
import { blocksOf, type Block, type Street, type Streets } from './streets';

export interface CitySite {
  layout: LevelLayout;
  rng: Rng;
  streets: Streets;
  halfSize: number;
  /** Furthest from the middle that anything may stand, on both axes. */
  limit: number;
  mothership: Vec2;
  claim: (p: Vec2, r: number) => void;
  findSpot: (r: number, near?: Vec2 & { within: number }) => Vec2 | null;
  addPerson: (p: Vec2, roster: Roster) => void;
}

/** The sides of a block, with the way that a building on it faces. */
const FACING = { down: 0, up: Math.PI } as const;
/** How far lamps and signs stand from the curb. */
const CURB = 0.8;
/** The road sign at the way out needs room for its posts. */
const SIGN_ROOM = JOURNEY.sign.postGap + 3;

const half = (kind: SceneryKind): { x: number; z: number } => {
  const shape = OBSTACLES[kind];
  return 'radius' in shape ? { x: shape.radius, z: shape.radius } : { x: shape.halfWidth, z: shape.halfLength };
};
const pickKind = (rng: Rng, list: readonly { kind: SceneryKind; weight: number }[]): SceneryKind =>
  pickWeighted(rng, list.map(({ kind, weight }) => ({ archetype: kind, weight }))) as SceneryKind;
/** Without the sidewalk. */
const inner = ({ x0, x1, z0, z1 }: Block): Block => ({ x0: x0 + STREETS.sidewalk, x1: x1 - STREETS.sidewalk, z0: z0 + STREETS.sidewalk, z1: z1 - STREETS.sidewalk });
const middleOf = (b: Block): Vec2 => ({ x: (b.x0 + b.x1) / 2, z: (b.z0 + b.z1) / 2 });
const isIn = (b: Block, p: Vec2): boolean => p.x > b.x0 && p.x < b.x1 && p.z > b.z0 && p.z < b.z1;

/** Fills the blocks between the streets. */
export function placeCity(site: CitySite, config: CityConfig): void {
  const { layout, rng, streets, halfSize, limit, mothership, claim, findSpot, addPerson } = site;
  const { journey } = layout;
  const onMap = (p: Vec2, margin = 0): boolean => Math.max(Math.abs(p.x), Math.abs(p.z)) < limit - margin;

  /** Small things on a sidewalk or in a park. */
  const addSmall = (kind: SceneryKind, p: Vec2, yaw: number, room = 1): void => {
    if (!onMap(p) || (journey && dist2d(p, journey.sign) < SIGN_ROOM)) return;
    layout.scenery.push({ x: p.x, z: p.z, kind, yaw, scale: 1 });
    claim(p, room);
  };
  /** A building. If its door is beyond the edge of the map, it is only there to be seen. */
  const build = (kind: SceneryKind, p: Vec2, yaw: number): SceneryItem => {
    const size = half(kind);
    const item: SceneryItem = { ...p, kind, yaw, scale: 1 };
    const [nx, nz] = [Math.ceil(size.x / 3), Math.ceil(size.z / 3)];
    for (let i = 0; i < nx; i++) {
      for (let k = 0; k < nz; k++) claim({ x: p.x + (((i + 0.5) / nx) * 2 - 1) * size.x, z: p.z + (((k + 0.5) / nz) * 2 - 1) * size.z }, 3.6);
    }
    if (onMap({ x: p.x, z: p.z + Math.cos(yaw) * size.z })) layout.scenery.push(item);
    else layout.backdrop.push(item);
    return item;
  };
  /** A row of buildings along the bottom or the top of a block, with alleys in between. */
  const row = (b: Block, facing: keyof typeof FACING, kinds: () => SceneryKind): SceneryItem[] => {
    const width = b.x1 - b.x0;
    const list: SceneryKind[] = [];
    let used = 0;
    for (let i = 0; i < 12; i++) {
      const kind = kinds();
      const more = half(kind).x * 2 + (list.length > 0 ? CITY.alley : 0);
      if (used + more > width) continue;
      list.push(kind);
      used += more;
    }
    const spare = (width - used) / (list.length + 1);
    let x = b.x0 + spare;
    return list.map((kind) => {
      const size = half(kind);
      const item = build(kind, { x: x + size.x, z: facing === 'down' ? b.z1 - size.z : b.z0 + size.z }, FACING[facing]);
      x += size.x * 2 + CITY.alley + spare;
      return item;
    });
  };
  const lowRise = (): SceneryKind => pickKind(rng, LOW_RISE);
  const highRise = (): SceneryKind => pickKind(rng, HIGH_RISE);

  const addParked = (p: Vec2, yaw: number): void => {
    layout.vehicles.push({ x: p.x, z: p.z, yaw, def: pickWeighted(rng, config.parked.roster.map(({ def, weight }) => ({ archetype: def, weight }))) });
    claim(p, 2.4);
  };
  /** Walks around a building with a flashlight. */
  const addGuard = ({ kind, x, z }: SceneryItem): void => {
    if (!onMap({ x, z }, 8)) return;
    const size = half(kind);
    const [w, l] = [size.x + 1.6, size.z + 1.6];
    const stops = ([[-w, -l], [0, -l], [w, -l], [w, l], [0, l], [-w, l]] as const).map(([dx, dz]) => ({ x: x + dx, z: z + dz }));
    layout.people.push({ ...stops[0]!, archetype: config.guard, route: { stops, next: 0 } });
  };

  const fill: Record<BlockUse, (b: Block) => void> = {
    shops: (b) => {
      row(b, 'up', lowRise);
      row(b, 'down', lowRise);
    },
    mixed: (b) => {
      let towers = 0;
      const one = (): SceneryKind => (towers++ === 0 ? highRise() : lowRise());
      const tallOnTop = rng.next() < 0.6;
      row(b, 'up', tallOnTop ? one : lowRise);
      row(b, 'down', tallOnTop ? lowRise : one);
    },
    tower: (b) => {
      const c = middleOf(b);
      const tower = build(highRise(), c, 0);
      for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
        const p = { x: c.x + x * ((b.x1 - b.x0) / 2 - 2.6), z: c.z + z * ((b.z1 - b.z0) / 2 - 2.6) };
        if (rng.next() < 0.7) addSmall('oak', p, 0, 1.6);
        else addSmall('bench', p, z > 0 ? Math.PI : 0, 1.4);
      }
      addGuard(tower);
    },
    parking: (b) => {
      const c = middleOf(b);
      const [booth] = row({ ...b, x1: b.x0 + 18 }, 'up', () => 'warehouse');
      for (const x of [-9, 9]) addSmall('streetLamp', { x: c.x + x, z: c.z + 2 }, 0);
      for (const z of [5.5, 12]) {
        for (let x = b.x0 + 3; x < b.x1 - 2; x += 3.4) {
          const p = { x, z: c.z + z };
          if (p.z < b.z1 - 2 && rng.next() < 0.4 && onMap(p, 3) && layout.vehicles.length < config.parked.most) addParked(p, rng.next() < 0.5 ? 0 : Math.PI);
        }
      }
      if (booth) addGuard(booth);
    },
    park: (b) => {
      const c = middleOf(b);
      const [w, l] = [(b.x1 - b.x0) / 2, (b.z1 - b.z0) / 2];
      const within = Math.max(w, l) - 1;
      for (const side of [-1, 1]) {
        const yaw = (-side * Math.PI) / 2;
        addSmall('streetLamp', { x: c.x + side * (w - 1), z: c.z + side * 5 }, yaw);
        for (const z of [-9, 12]) addSmall('bench', { x: c.x + side * (w - 1.5), z: c.z + z }, yaw, 1.4);
      }
      for (let i = 0; i < CITY.treesPerPark; i++) {
        const p = findSpot(1.6, { ...c, within });
        if (!p || !isIn(b, p)) continue;
        layout.scenery.push({ ...p, kind: 'oak', yaw: rng.range(0, Math.PI * 2), scale: rng.range(0.8, 1.15) });
        claim(p, 1.8);
      }
      const people = rng.int(...config.parkPeople.count);
      for (let i = 0; i < people; i++) {
        const p = findSpot(0.8, { ...c, within });
        if (p && isIn(b, p)) addPerson(p, config.parkPeople.roster);
      }
    },
  };

  /** Lamps and signs at the curb, with their arms over the street. Not every street is lit. */
  const litStreets = new Set<Street>(streets.across.filter((_, i) => i % 2 === 0));
  const furnish = (block: Block): void => {
    const c = middleOf(block);
    const { avenue } = streets;
    for (const [x, side] of [[block.x0, 1], [block.x1, -1]] as const) {
      if (Math.abs(x - avenue.at) > avenue.halfWidth + 1) continue;
      for (const z of [-0.28, 0.28]) addSmall('streetLamp', { x: x + side * CURB, z: c.z + z * (block.z1 - block.z0) }, (-side * Math.PI) / 2);
      const corner = side === 1 ? { z: block.z1 - CURB, yaw: 0 } : { z: block.z0 + CURB, yaw: Math.PI };
      addSmall('trafficLight', { x: x + side * CURB, z: corner.z }, corner.yaw);
    }
    const below = streets.across.find((s) => Math.abs(s.at - s.halfWidth - block.z1) < 0.01);
    if (below && litStreets.has(below)) addSmall('streetLamp', { x: c.x, z: block.z1 - CURB }, 0);
    if (rng.next() < CITY.hydrantChance) addSmall('hydrant', { x: c.x + rng.range(-12, 12), z: block.z0 + CURB }, Math.PI, 0.7);
  };
  /** People in front of places that are still open. */
  const addNightlife = (block: Block): void => {
    for (const s of layout.scenery.filter((i) => OPEN_LATE.includes(i.kind) && isIn(block, i))) {
      if (rng.next() >= config.nightlife.chance) continue;
      const out = Math.cos(s.yaw);
      const front = { x: s.x, z: s.z + out * (half(s.kind).z + 1.6) };
      const size = rng.int(...config.nightlife.size);
      for (let i = 0; i < size; i++) {
        const p = { x: front.x + (i - (size - 1) / 2) * 1.3 + 2.4, z: front.z + (i % 2) * 0.5 * out };
        if (onMap(p)) layout.people.push({ ...p, archetype: pickWeighted(rng, config.nightlife.roster), pen: { ...front, roam: 4 } });
      }
      if (rng.next() < CITY.foodCartChance) addSmall('foodCart', { x: front.x - 4.2, z: front.z }, s.yaw, 1.2);
    }
  };
  /** Deliveries and garbage go to the alley in the middle of the block. */
  const fillAlley = (block: Block): void => {
    const alley = { ...middleOf(block), within: 10 };
    for (const [prop, chance] of [['dumpster', CITY.dumpsterChance], ['cargoBox', 0.8], ['crate', 1]] as const) {
      const p = rng.next() < chance ? findSpot(1.3, alley) : null;
      if (!p) continue;
      layout.props.push({ ...p, prop, yaw: prop === 'dumpster' ? 0 : rng.range(0, Math.PI) });
      claim(p, 1.3);
    }
    const p = rng.next() < config.workers.chance ? findSpot(0.8, alley) : null;
    if (p) addPerson(p, config.workers.roster);
  };
  /** Around the block on the sidewalk, some one way and some the other. */
  const addWalkers = (b: Block): void => {
    const [x0, x1, z0, z1] = [b.x0 - 1.4, b.x1 + 1.4, b.z0 - 1.4, b.z1 + 1.4];
    const corners = [{ x: x0, z: z0 }, { x: x1, z: z0 }, { x: x1, z: z1 }, { x: x0, z: z1 }];
    if (!corners.every((p) => onMap(p))) return;
    const stops = corners.flatMap((from, i) => {
      const to = corners[(i + 1) % 4]!;
      const n = Math.ceil(dist2d(from, to) / CITY.stepLength);
      return Array.from({ length: n }, (_, k) => ({ x: from.x + ((to.x - from.x) * k) / n, z: from.z + ((to.z - from.z) * k) / n }));
    });
    const walkers = rng.int(...config.walkers.count);
    for (let i = 0; i < walkers; i++) {
      const way = rng.next() < 0.5 ? stops : [...stops].reverse();
      const next = rng.int(0, way.length - 1);
      layout.people.push({ ...way[next]!, archetype: pickWeighted(rng, config.walkers.roster), route: { stops: way, next } });
    }
  };

  const blocks = blocksOf(streets);
  const rally = config.protest ? pickRallyBlock(blocks, streets, limit, journey ? [mothership, journey.sign] : [mothership], rng) : null;
  for (const block of blocks) {
    const b = inner(block);
    const c = middleOf(b);
    if (block === rally && config.protest) {
      layout.protest = placeProtest({ layout, rng, streets, limit, claim }, block, b, config.protest);
      layout.lots.push({ ...b, cover: 'grass' });
      furnish(block);
      continue;
    }
    const use = pickWeighted(rng, config.blocks.map((u) => ({ archetype: u.use, weight: u.weight }))) as BlockUse;
    if (Math.max(Math.abs(c.x), Math.abs(c.z)) > halfSize + 22) {
      // Towers further up the map make a skyline. Further down they would only be in the way of the camera.
      fill[c.z < -halfSize && rng.next() < 0.6 ? 'mixed' : 'shops'](b);
      layout.lots.push({ ...b, cover: 'paving' });
      continue;
    }
    // The mothership needs an open sky, and the road sign has to be seen.
    const open = isIn(block, mothership) || (journey !== null && isIn(block, journey.sign));
    const now = open ? 'park' : c.z > halfSize - 5 && use !== 'park' ? 'shops' : use;
    fill[now](b);
    layout.lots.push({ ...b, cover: now === 'park' ? 'grass' : now === 'parking' ? 'asphalt' : 'paving' });
    furnish(block);
    addNightlife(block);
    if (now === 'shops' || now === 'mixed' || now === 'parking') fillAlley(block);
    addWalkers(b);
  }

  // Vehicles at the curb, away from the corners. The avenue stays clear.
  const parkBeside = (line: Street, from: number, to: number, yaw: number, place: (along: number, aside: number) => Vec2): void => {
    for (const side of [-1, 1]) {
      const along = rng.range(from + STREETS.parkedFromCorner, to - STREETS.parkedFromCorner);
      const p = place(along, line.at + side * STREETS.parkedOut);
      if (rng.next() < config.parked.chance && onMap(p, 4) && layout.vehicles.length < config.parked.most) addParked(p, side > 0 ? yaw : yaw + Math.PI);
    }
  };
  // Starting anywhere, so that the limit doesn't always leave the same corner empty.
  const first = rng.int(0, blocks.length - 1);
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[(first + i * 7) % blocks.length]!;
    const right = streets.along.find((s) => Math.abs(s.at - s.halfWidth - b.x1) < 0.01);
    const below = streets.across.find((s) => Math.abs(s.at - s.halfWidth - b.z1) < 0.01);
    if (right && right !== streets.avenue) parkBeside(right, b.z0, b.z1, Math.PI, (z, x) => ({ x, z }));
    if (below) parkBeside(below, b.x0, b.x1, Math.PI / 2, (x, z) => ({ x, z }));
  }
  if (layout.protest) clearMarch(layout, layout.protest);
}
