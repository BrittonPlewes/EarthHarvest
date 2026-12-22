import { DECK, SECTORS, type ContainmentConfig } from '../config/containment';
import type { Vec2 } from '../core/math';
import type { Rng } from '../core/rng';
import type { LevelLayout, SceneryItem } from './generateLevel';
import { pickWeighted } from './roster';

export interface CellSpot extends Vec2 {
  angle: number;
  /** Seconds into the night at which its field gives way. */
  failsAt: number;
}
export interface AirlockSpot extends Vec2 {
  angle: number;
}
/** The deck of the mothership: cells around the core, and airlocks in the hull. */
export interface ContainmentLayout {
  cells: CellSpot[];
  airlocks: AirlockSpot[];
}

const TURN = Math.PI * 2;
const SECTOR = TURN / SECTORS;
export const onCircle = (angle: number, r: number): Vec2 => ({ x: Math.sin(angle) * r, z: Math.cos(angle) * r });
const angleOf = (p: Vec2): number => Math.atan2(p.x, p.z);
/** The short way round from one angle to another. */
const turnTo = (from: number, to: number): number => Math.atan2(Math.sin(to - from), Math.cos(to - from));

/** Longest straight stretch along a circle. */
const STEP = 9;

/** Along a circle, from one angle to another. */
function arc(r: number, from: number, to: number): Vec2[] {
  const turn = turnTo(from, to);
  const n = Math.max(1, Math.ceil((Math.abs(turn) * r) / STEP));
  return Array.from({ length: n }, (_, i) => onCircle(from + (turn * (i + 1)) / n, r));
}

/** The airlock that is the shortest way from here, or the one next to it. */
export function airlockFor(from: Vec2, wander: boolean, left: boolean): number {
  const near = Math.round(angleOf(from) / SECTOR);
  return (((near + (wander ? (left ? 1 : -1) : 0)) % SECTORS) + SECTORS) % SECTORS;
}

/** The way on foot from anywhere on the deck to an airlock: around the cells, out through a doorway, and along the corridor. */
export function escapeRoute(from: Vec2, airlock: number): Vec2[] {
  const { wall, inner, aisle, corridor, cells } = DECK;
  const r = Math.hypot(from.x, from.z);
  const a = angleOf(from);
  const goal = airlock * SECTOR;
  const end = onCircle(goal, DECK.airlock.at);
  if (r > wall.at) return [...arc(corridor, a, goal), end];
  // Doorways are halfway between the cells. Of the two beside them, the one nearer to where they are going.
  const slice = Math.floor(a / SECTOR);
  const options = [(slice + 0.5) * SECTOR];
  const middle = Math.round(a / SECTOR) * SECTOR;
  if (Math.abs(turnTo(a, middle)) < SECTOR / 4) options.push(middle - SECTOR / 2, middle + SECTOR / 2);
  const cost = (door: number): number => Math.abs(turnTo(a, door)) + Math.abs(turnTo(door, goal));
  const door = options.reduce((best, d) => (cost(d) < cost(best) - 1e-6 ? d : best));
  const way: Vec2[] = [];
  const inCell = Math.hypot(from.x - onCircle(middle, cells.at).x, from.z - onCircle(middle, cells.at).z) < cells.radius + 1;
  if (r < cells.at && !inCell) {
    if (r > aisle) way.push(onCircle(a, aisle));
    way.push(...arc(aisle, a, door));
  } else if (Math.abs(turnTo(a, door)) > 0.12) way.push(onCircle(a, inner), ...arc(inner, a, door));
  way.push(onCircle(door, inner), onCircle(door, wall.at + 4), ...arc(corridor, door, goal), end);
  return way;
}

/** The low wall with its doorways, and the hull with an airlock in the middle of each sector. Pylons stand in the wall, at these angles from the airlocks. */
export function placeHull(layout: LevelLayout, sectors: number, pylons: readonly number[]): void {
  const { wall, hull } = DECK;
  const sector = TURN / sectors;
  const add = (kind: SceneryItem['kind'], angle: number, r: number): void =>
    void layout.scenery.push({ ...onCircle(angle, r), kind, yaw: angle, scale: 1 });
  for (let s = 0; s < sectors; s++) {
    // The wall runs from one doorway to the next.
    const length = sector - wall.doorway / wall.at;
    const n = Math.round((length * wall.at) / 6.9);
    for (let i = 0; i < n; i++) add('bulkhead', s * sector + ((i + 0.5) / n - 0.5) * length, wall.at);
    for (const aside of pylons) add('pylon', s * sector + aside, wall.at);
    add('airlock', s * sector, hull);
    const rest = sector - 9.6 / hull;
    const plates = Math.round((rest * hull) / 10.15);
    for (let i = 0; i < plates; i++) add('hullPlate', (s + 0.5) * sector + ((i + 0.5) / plates - 0.5) * rest, hull);
  }
}

/** Furnishes the deck, and fills the cells. */
export function placeContainment({ layout, rng }: { layout: LevelLayout; rng: Rng }, config: ContainmentConfig): ContainmentLayout {
  const { cells } = DECK;
  // The order in which they give way.
  const order = config.cells.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i--) {
    const k = rng.int(0, i);
    [order[i], order[k]] = [order[k]!, order[i]!];
  }
  const spots: CellSpot[] = config.cells.map((_, i) => ({ ...onCircle(i * SECTOR, cells.at), angle: i * SECTOR, failsAt: config.firstSec + order.indexOf(i) * config.everySec }));
  spots.forEach((spot, cell) => {
    const { roster, people, animals, one } = config.cells[cell]!;
    const crowd = Array.from({ length: rng.int(...people) - (one ? 1 : 0) }, () => pickWeighted(rng, roster));
    if (one) crowd.push(one);
    for (let i = 0; i < (animals?.count ?? 0); i++) crowd.push(animals!.archetype);
    const spin = rng.range(0, TURN);
    crowd.forEach((archetype, i) => {
      // Spread out like the seeds of a sunflower, so nobody starts inside somebody else.
      const p = onCircle(spin + i * 2.39996, Math.sqrt((i + 0.5) / crowd.length) * cells.roam);
      layout.people.push({ x: spot.x + p.x, z: spot.z + p.z, archetype, pen: { x: spot.x, z: spot.z, roam: cells.roam }, cell });
    });
  });

  placeHull(layout, SECTORS, [0]);
  return { cells: spots, airlocks: Array.from({ length: SECTORS }, (_, i) => ({ ...onCircle(i * SECTOR, DECK.airlock.at), angle: i * SECTOR })) };
}
