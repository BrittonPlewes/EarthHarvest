import { PROTEST, type ProtestConfig } from '../config/protest';
import { STREETS } from '../config/city';
import { dist2d, type Vec2 } from '../core/math';
import type { Rng } from '../core/rng';
import type { LevelLayout } from './generateLevel';
import { pickWeighted } from './roster';
import type { Block, Streets } from './streets';

/** Where the protest is, for drawing it: the stage's back wall and the way it faces (always +z). */
export interface ProtestLayout {
  stage: Vec2;
  /** The park, without its sidewalk. */
  park: Block;
  /** Where the speaker stands, raised up on the stage. */
  speaker: Vec2;
}

export interface ProtestSite {
  layout: LevelLayout;
  rng: Rng;
  streets: Streets;
  limit: number;
  claim: (p: Vec2, r: number) => void;
}

const middleOf = (b: Block): Vec2 => ({ x: (b.x0 + b.x1) / 2, z: (b.z0 + b.z1) / 2 });

/** The block the protest gathers in: one of the parks close to the middle, but not the mothership's, and with a street below it to march along. */
export function pickRallyBlock(blocks: readonly Block[], streets: Streets, limit: number, avoid: readonly Vec2[], rng: Rng): Block | null {
  const isIn = (b: Block, p: Vec2): boolean => p.x > b.x0 - 2 && p.x < b.x1 + 2 && p.z > b.z0 - 2 && p.z < b.z1 + 2;
  const fits = (b: Block): boolean =>
    Math.max(Math.abs(b.x0), Math.abs(b.x1), Math.abs(b.z0)) < limit - 4 &&
    streets.across.some((s) => Math.abs(s.at - s.halfWidth - b.z1) < 0.01 && Math.abs(s.at) < limit - 6) &&
    !avoid.some((p) => isIn(b, p));
  const options = blocks.filter(fits).sort((a, b) => dist2d(middleOf(a), { x: 0, z: 0 }) - dist2d(middleOf(b), { x: 0, z: 0 }));
  return options[Math.min(options.length - 1, rng.int(0, 1))] ?? null;
}

/**
 * The protest: a stage at the back of the park with the speaker on it, a crowd in front, and a march coming along the street below
 * and turning into the park. `block` includes the sidewalk; `park` doesn't.
 */
export function placeProtest({ layout, rng, streets, limit, claim }: ProtestSite, block: Block, park: Block, config: ProtestConfig): ProtestLayout {
  const { stage: size } = PROTEST;
  const c = middleOf(park);
  const stage = { x: c.x, z: park.z0 + 1.2 };
  const speaker = { x: c.x, z: stage.z + size.depth / 2 };
  layout.scenery.push({ ...stage, kind: 'rallyStage', yaw: 0, scale: 1 });
  layout.flats.push({ ...speaker, radius: 0, plinth: { halfX: size.halfWidth - 2.6, halfZ: size.depth / 2 - 2.6, height: size.height } });
  claim({ x: c.x, z: stage.z + size.depth / 2 }, size.halfWidth + 1);
  layout.people.push({ ...speaker, archetype: config.speaker, pen: { ...speaker, roam: 0.5 }, faces: { x: c.x, z: park.z1 } });
  const lamps: Vec2[] = [
    { x: park.x0 + 1.2, z: park.z0 + 1.2 },
    { x: park.x1 - 1.2, z: park.z0 + 1.2 },
    { x: park.x0 + 1.2, z: park.z1 - 1.2 },
    { x: park.x1 - 1.2, z: park.z1 - 1.2 },
  ].slice(0, config.floodlights);
  for (const p of lamps) {
    layout.scenery.push({ ...p, kind: 'floodlight', yaw: Math.atan2(speaker.x - p.x, speaker.z + 6 - p.z), scale: 1 });
    claim(p, 1);
  }

  // Places to stand in front of the stage, the closest first.
  const front = stage.z + size.depth + 2.5;
  const spots: Vec2[] = [];
  for (let z = front; z < park.z1 - 2.5; z += PROTEST.spacing) {
    for (let x = park.x0 + 2.5; x < park.x1 - 2.5; x += PROTEST.spacing) spots.push({ x: x + rng.range(-0.35, 0.35), z: z + rng.range(-0.35, 0.35) });
  }
  spots.sort((a, b) => dist2d(a, speaker) - dist2d(b, speaker) + rng.range(-3, 3));
  const faces = { x: speaker.x, z: speaker.z };
  const crowd = Math.min(spots.length, rng.int(...config.crowd));
  for (const p of spots.splice(0, crowd)) {
    layout.people.push({ ...p, archetype: pickWeighted(rng, config.roster), pen: { ...p, roam: 1.2 }, faces });
    claim(p, 0.6);
  }

  // The march, along the street below the park, from whichever side has more room.
  const street = streets.across.find((s) => Math.abs(s.at - s.halfWidth - block.z1) < 0.01)!;
  const way = limit - park.x1 > park.x0 + limit ? 1 : -1;
  const entry = way > 0 ? park.x1 - 4 : park.x0 + 4;
  const lanes: number[] = [];
  for (let z = -street.halfWidth + 1.4; z <= street.halfWidth - 1.4; z += PROTEST.lanes) lanes.push(street.at + z);
  const marchers = rng.int(...config.marchers);
  const start = entry + way * config.column;
  for (let i = 0; i < marchers; i++) {
    const lane = lanes[i % lanes.length]!;
    const x = start + way * Math.floor(i / lanes.length) * PROTEST.rows + rng.range(-0.3, 0.3);
    if (Math.abs(x) > limit - 2) break;
    const stops: Vec2[] = [];
    for (let s = x - way * PROTEST.step; (s - entry) * way > 0; s -= way * PROTEST.step) stops.push({ x: s, z: lane });
    // Into the park, and up to a place in the crowd.
    const inside = { x: entry - way * (lane - street.at + 6), z: park.z1 - 2 };
    const place = spots.shift() ?? { x: c.x + rng.range(-8, 8), z: park.z1 - 3 };
    stops.push({ x: entry, z: lane }, inside, place);
    layout.people.push({ x, z: lane, archetype: pickWeighted(rng, config.roster), route: { stops, next: 0, once: true }, pen: { ...place, roam: 1.2 }, faces });
  }
  return { stage, park, speaker };
}

/** Nothing parks where the march goes. */
export function clearMarch(layout: LevelLayout, protest: ProtestLayout): void {
  const marchers = layout.people.filter((p) => p.route?.once);
  const zs = marchers.map((p) => p.z);
  const xs = marchers.map((p) => p.x);
  if (zs.length === 0) return;
  const [z0, z1, x0, x1] = [Math.min(...zs) - STREETS.sidewalk, Math.max(...zs) + STREETS.sidewalk, Math.min(...xs, protest.park.x0) - 4, Math.max(...xs, protest.park.x1) + 4];
  for (let i = layout.vehicles.length - 1; i >= 0; i--) {
    const v = layout.vehicles[i]!;
    if (v.z > z0 && v.z < z1 && v.x > x0 && v.x < x1) layout.vehicles.splice(i, 1);
  }
}
