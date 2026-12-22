import { beforeAll, describe, expect, it } from 'vitest';
import { DECK, ESCAPE, SECTORS } from '../src/config/containment';
import { CONTAINMENT_LEVEL } from '../src/config/level';
import { LOOP } from '../src/config/loop';
import type { SimEvent } from '../src/core/events';
import { dist2d, limitLength, type Vec2 } from '../src/core/math';
import { GameSim } from '../src/core/sim';
import type { InputState } from '../src/input/InputState';
import type { PersonEntity } from '../src/entities/liftable';
import { initPhysics } from '../src/physics/physics';
import { isEarthling } from '../src/systems/containment';
import { nightLevel, shipStats, trialProgress } from '../src/systems/progression';
import { escapeRoute, onCircle } from '../src/world/containment';
import { generateLevel } from '../src/world/generateLevel';

beforeAll(initPhysics);
const level = nightLevel(CONTAINMENT_LEVEL, 10);
const IDLE: InputState = { move: { x: 0, z: 0 }, beam: false };

/** An ordinary pilot: picks up whoever is nearest, and goes back once the hold is getting full. `slack` is wasted time per catch. */
function pilot(sim: GameSim, slack: number): () => InputState {
  let home = false;
  let rest = 0;
  let aboard = 0;
  return () => {
    const { ship, cargo, items, beam } = sim;
    if (cargo.length > aboard) rest = slack;
    aboard = cargo.length;
    rest -= LOOP.stepSec;
    const free = items.filter((i): i is PersonEntity => i.kind === 'person' && isEarthling(i.npc.archetype) && !i.npc.contained && i.npc.mode !== 'lifted');
    if (cargo.length === 0) home = false;
    if (sim.load > 0.8 || beam.blocked || (cargo.length > 0 && free.length === 0)) home = true;
    if (rest > 0) return IDLE;
    const target = home ? { x: 0, z: 0 } : (beam.target?.pos ?? free.sort((a, b) => dist2d(a.pos, ship.pos) - dist2d(b.pos, ship.pos))[0]?.pos ?? onCircle(0.5, 20));
    const d = dist2d(target, ship.pos);
    const to = { x: target.x - ship.pos.x, z: target.z - ship.pos.z };
    const wish = limitLength({ x: to.x / 6, z: to.z / 6 }, 1);
    // Around a pylon that is in the way.
    if (d > 8 && Math.hypot(ship.vel.x, ship.vel.z) < 2) Object.assign(wish, { x: wish.x - wish.z, z: wish.z + wish.x });
    return { move: beam.target ? { x: 0, z: 0 } : wish, beam: !home && (d < 3 || beam.target !== null) };
  };
}

function play(seed: number, input: (sim: GameSim) => () => InputState): { sim: GameSim; events: SimEvent[] } {
  const { upgrades, extras } = trialProgress(10, seed);
  const sim = new GameSim(level, seed, shipStats(upgrades, extras));
  const events: SimEvent[] = [];
  const read = input(sim);
  for (let i = 0; i < level.durationSec / LOOP.stepSec + 5 && sim.status === 'playing'; i++) {
    sim.step(read());
    events.push(...sim.drainEvents());
  }
  return { sim, events };
}

describe('the deck', () => {
  it.each([1, 2, 3])('keeps everyone inside a cell at first (seed %i)', (seed) => {
    const layout = generateLevel(level, seed);
    const { cells, airlocks } = layout.containment!;
    expect(cells).toHaveLength(SECTORS);
    expect(airlocks).toHaveLength(SECTORS);
    for (const p of layout.people) expect(dist2d(p, cells[p.cell!]!)).toBeLessThan(DECK.cells.radius - 1);
    // One after another, not always in the same order.
    const times = cells.map((c) => c.failsAt).sort((a, b) => a - b);
    for (let i = 1; i < times.length; i++) expect(times[i]! - times[i - 1]!).toBe(CONTAINMENT_LEVEL.containment!.everySec);
    expect(layout.vehicles).toHaveLength(0);
    expect(layout.props).toHaveLength(0);
  });
  it('has a way to every airlock from anywhere, without crossing a wall or a cell', () => {
    const { wall, cells } = DECK;
    const gap = wall.doorway / 2 / wall.at;
    for (let k = 0; k < 400; k++) {
      const from = onCircle(k * 0.7, 10 + (k * 7.3) % 60);
      if (Math.abs(Math.hypot(from.x, from.z) - wall.at) < 2) continue;
      const home = Array.from({ length: SECTORS }, (_, i) => i).find((i) => dist2d(from, onCircle((i * Math.PI * 2) / SECTORS, cells.at)) < cells.radius + 1);
      for (let lock = 0; lock < SECTORS; lock++) {
        const way: Vec2[] = [from, ...escapeRoute(from, lock)];
        expect(dist2d(way.at(-1)!, onCircle((lock * Math.PI * 2) / SECTORS, DECK.airlock.at))).toBeLessThan(0.01);
        for (let i = 1; i < way.length; i++) {
          for (let t = 0; t <= 1; t += 0.05) {
            const p = { x: way[i - 1]!.x + (way[i]!.x - way[i - 1]!.x) * t, z: way[i - 1]!.z + (way[i]!.z - way[i - 1]!.z) * t };
            if (Math.abs(Math.hypot(p.x, p.z) - wall.at) < 0.8) {
              const a = Math.atan2(p.x, p.z) / ((Math.PI * 2) / SECTORS) - 0.5;
              expect(Math.abs(a - Math.round(a)) * ((Math.PI * 2) / SECTORS)).toBeLessThan(gap - 0.02);
            }
            for (let c = 0; c < SECTORS; c++) if (c !== home) expect(dist2d(p, onCircle((c * Math.PI * 2) / SECTORS, cells.at))).toBeGreaterThan(cells.radius);
          }
        }
      }
    }
  });
});

describe('a containment leak', () => {
  it('is lost by watching: they all end up in space', () => {
    const { sim, events } = play(1, () => () => IDLE);
    const c = sim.containment!;
    expect(sim.status).toBe('lost');
    expect(c.returned).toBe(0);
    expect(c.lost).toBeGreaterThan(c.total - c.needed);
    expect(c.drifters.length).toBeGreaterThanOrEqual(c.lost);
    expect(events.filter((e) => e.type === 'escaped' && e.first)).toHaveLength(1);
    // Way beyond the hull, still in one piece.
    const first = c.drifters[0]!;
    expect(first.person.npc.mode).toBe('falling');
    expect(Number.isFinite(first.person.pos.x + first.person.rot.w)).toBe(true);
    expect(sim.elapsedSec).toBeLessThan(level.durationSec);
    sim.dispose();
  });
  it.each([1, 2])('is won by an ordinary pilot who wastes a second on every catch (seed %i)', (seed) => {
    const { sim } = play(seed, (s) => pilot(s, 1));
    const c = sim.containment!;
    expect(sim.status).toBe('won');
    expect(c.returned).toBeGreaterThanOrEqual(c.needed);
    expect(c.returned + c.lost).toBe(c.total);
    expect(sim.extraCredits).toBe((c.returned - c.needed) * ESCAPE.extraCredits);
    sim.dispose();
  });
  it('nobody can be taken out of a cell that still holds, and all of them get to an airlock once it fails', () => {
    const sim = new GameSim(level, 4);
    const last = sim.containment!.cells.reduce((a, b) => (b.failsAt > a.failsAt ? b : a));
    Object.assign(sim.ship.pos, { x: last.x, z: last.z });
    for (let i = 0; i < 240; i++) sim.step({ ...IDLE, beam: true });
    expect(sim.beam.target).toBeNull();
    expect(last.people.every((p) => p.npc.contained)).toBe(true);
    // Play on past the end, to see that nobody gets stuck.
    const c = sim.containment!;
    c.needed = 0;
    for (let i = 0; i < 190 / LOOP.stepSec && sim.status === 'playing'; i++) sim.step(IDLE);
    expect(c.lost).toBe(c.total);
    expect(sim.items.filter((i) => i.kind === 'person')).toHaveLength(0);
    sim.dispose();
  });
  it('waits a little at the airlock, and whoever is taken up before it opens is safe', () => {
    const sim = new GameSim(level, 2);
    const c = sim.containment!;
    while (!c.airlocks.some((a) => a.cycleSec !== null)) sim.step(IDLE);
    const lock = c.airlocks.find((a) => a.cycleSec !== null)!;
    expect(lock.cycleSec).toBeGreaterThan(ESCAPE.cycleSec - 0.1);
    Object.assign(sim.ship.pos, { x: lock.x, z: lock.z });
    for (let i = 0; i < 300 && sim.cargo.length === 0; i++) sim.step({ ...IDLE, beam: true });
    expect(sim.cargo[0]).toMatchObject({ earthling: true });
    sim.dispose();
  });
});
