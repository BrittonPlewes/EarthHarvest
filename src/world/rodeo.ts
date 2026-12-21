import type { Roster } from '../config/level';
import { RODEO, type RodeoConfig } from '../config/rodeo';
import type { Vec2 } from '../core/math';
import type { Rng } from '../core/rng';
import type { LevelLayout } from './generateLevel';
import { pickWeighted } from './roster';
import type { Bank } from './terrain';

export interface RodeoSite {
  layout: LevelLayout;
  rng: Rng;
  /** How far from the middle anything may stand. */
  limit: number;
  findSpot: (r: number, near?: Vec2 & { within: number }) => Vec2 | null;
  claim: (p: Vec2, r: number) => void;
}

/** Where a rodeo is, for drawing it. */
export type RodeoLayout = Vec2 & { arena: number; bank: Bank };

const { PI, sin, cos, abs, atan2 } = Math;
/** An angle folded into -PI..PI, so 0 is straight toward +z. */
const fold = (a: number): number => atan2(sin(a), cos(a));

/**
 * A rodeo: a ring of dirt behind a fence, with stands on a bank all the way round but for the gate, which faces +z.
 * Fans fill the stands, riders go round the ring, animals wait in pens behind, and the ranchers' trucks are parked by the gate.
 */
export function placeRodeo({ layout, rng, limit, findSpot, claim }: RodeoSite, config: RodeoConfig): boolean {
  const { arena, stands } = config;
  const inner = arena + stands.from;
  const bank: Bank = { inner, top: inner + stands.depth, outer: inner + stands.depth + stands.back, height: stands.height, gate: stands.gate };
  // Room for the stands, the floodlights and the parking lot.
  const room = bank.outer + 14;
  const inside = (p: Vec2 | null): p is Vec2 => p !== null && Math.max(abs(p.x), abs(p.z)) <= limit - room;
  let center: Vec2 | null = null;
  for (let i = 0; i < 40 && !inside(center); i++) center = findSpot(i < 20 ? room + 8 : room);
  if (!inside(center)) return false;
  const c = center;
  layout.rodeo = { ...c, arena, bank };
  // First, so that anything else that needs level ground still gets its own height.
  layout.flats.unshift({ ...c, radius: bank.outer + 2, bank });
  const at = (a: number, r: number): Vec2 => ({ x: c.x + sin(a) * r, z: c.z + cos(a) * r });
  const add = (p: Vec2, kind: 'fence' | 'floodlight' | 'trailer', yaw: number, r: number): void => {
    layout.scenery.push({ ...p, kind, yaw, scale: 1 });
    claim(p, r);
  };
  const person = (p: Vec2, roster: Roster, pen: Vec2 & { roam: number }): void => {
    layout.people.push({ ...p, archetype: pickWeighted(rng, roster), pen });
    claim(p, 0.6);
  };
  const ring = (middle: Vec2, r: number, gap: number): void => {
    const panels = Math.round((PI * 2 * r) / RODEO.panel);
    for (let i = 0; i < panels; i++) {
      const a = ((i + 0.5) / panels) * PI * 2;
      if (abs(fold(a)) < gap / 2) continue;
      add({ x: middle.x + sin(a) * r, z: middle.z + cos(a) * r }, 'fence', a, 0.3);
    }
  };

  // The fence round the ring, with a gate toward the parking lot.
  ring(c, arena, (RODEO.panel * 2) / arena);
  for (let i = 0; i < config.floodlights; i++) {
    const a = ((i + 0.5) / config.floodlights) * PI * 2;
    add(at(a, bank.outer + RODEO.lightsOut), 'floodlight', a + PI, 0.6);
  }

  // Fans in the stands, a seat each.
  const seats: Vec2[] = [];
  for (let r = inner + 0.8; r < bank.top - 0.4; r += RODEO.row) {
    const step = 1.1 / r;
    for (let a = 0; a < PI * 2; a += step) if (abs(fold(a)) > stands.gate / 2 + 0.1) seats.push(at(a + rng.range(-0.2, 0.2) * step, r));
  }
  const fans = Math.min(seats.length, rng.int(...config.fans));
  for (let i = 0; i < fans; i++) {
    const [seat] = seats.splice(Math.floor(rng.next() * seats.length), 1);
    if (seat) person(seat, config.roster, { ...seat, roam: 0.5 });
  }

  // In the ring: riders going round, and a few people standing about.
  const floor = { ...c, roam: arena - 3 };
  const inRing = (): Vec2 => at(rng.range(0, PI * 2), Math.sqrt(rng.next()) * (arena - 3));
  for (let i = rng.int(...config.horses); i > 0; i--) person(inRing(), [{ archetype: 'horseRider', weight: 1 }], floor);
  for (let i = rng.int(...config.bulls); i > 0; i--) person(inRing(), [{ archetype: 'bullRider', weight: 1 }], floor);
  for (let i = rng.int(...config.hands); i > 0; i--) person(inRing(), config.roster, { ...c, roam: arena - 5 });

  // The ranchers' trucks by the gate.
  for (let i = 0; i < config.trucks; i++) {
    const side = i % 2 === 0 ? 1 : -1;
    const p = { x: c.x + side * (8 + Math.floor(i / 2) * 4.5), z: c.z + bank.outer + 5 };
    layout.vehicles.push({ ...p, def: 'farmTruck', yaw: rng.range(-0.15, 0.15) });
    claim(p, 3);
  }
  for (let i = 0; i < config.trailers; i++) {
    const p = { x: c.x + (i - (config.trailers - 1) / 2) * 9, z: c.z + bank.outer + 12 };
    add(p, 'trailer', PI / 2 + rng.range(-0.1, 0.1), 3.5);
  }
  // Nothing else goes on the rodeo grounds...
  claim(c, bank.outer + 1);
  // ...but for pens of animals waiting their turn, just behind the stands.
  for (let i = 0; i < config.pens.count; i++) {
    const a = PI * (0.6 + i * 0.8) * (i % 2 ? -1 : 1);
    const middle = at(a, bank.outer + config.pens.radius + 3);
    const spot = findSpot(config.pens.radius + 1, { ...middle, within: 10 });
    if (!spot) continue;
    ring(spot, config.pens.radius, 0);
    for (let k = rng.int(...config.pens.size); k > 0; k--) {
      const p = findSpot(0.9, { ...spot, within: config.pens.radius - 1.5 });
      if (p) person(p, config.pens.roster, { ...spot, roam: config.pens.radius - 1.5 });
    }
    claim(spot, config.pens.radius + 1);
  }
  return true;
}
