import { beforeAll, describe, expect, it } from 'vitest';
import { TRIBUTE_LEVEL } from '../src/config/level';
import { LOOP } from '../src/config/loop';
import { TRIBUTE } from '../src/config/tribute';
import type { SimEvent } from '../src/core/events';
import { dist2d, limitLength, type Vec2 } from '../src/core/math';
import { GameSim } from '../src/core/sim';
import type { InputState } from '../src/input/InputState';
import { initPhysics } from '../src/physics/physics';
import { landFor, nightLevel, roadPlaceFor, shipStats, trialProgress } from '../src/systems/progression';
import { blownOpen } from '../src/systems/tribute';

beforeAll(initPhysics);
const level = nightLevel(TRIBUTE_LEVEL, 11);
const IDLE: InputState = { move: { x: 0, z: 0 }, beam: false };

/** An ordinary pilot: fetches canisters, drops them on the nearest airlock, and gets out. `slack` is wasted time per catch and drop.
 * Takes up to `guards` guards out of the fight along the way, whenever one is close by. */
function pilot(sim: GameSim, slack: number, guards = 0): () => InputState {
  let rest = 0;
  let aboard = 0;
  let pressed = false;
  let stuck = 0;
  return () => {
    const { ship, cargo, items, beam } = sim;
    const t = sim.tribute!;
    if (cargo.length > aboard) rest = slack;
    // Lets it fall.
    if (cargo.length < aboard) rest = Math.max(slack, 1.7);
    aboard = cargo.length;
    rest -= LOOP.stepSec;
    const near = <T extends Vec2>(all: readonly T[]): T | undefined => [...all].sort((a, b) => dist2d(a, ship.pos) - dist2d(b, ship.pos))[0];
    const go = (to: Vec2, beamOn = false): InputState => {
      const wish = limitLength({ x: (to.x - ship.pos.x) / 5, z: (to.z - ship.pos.z) / 5 }, 1);
      // Around a pylon that is in the way.
      stuck = dist2d(to, ship.pos) > 6 && Math.hypot(ship.vel.x, ship.vel.z) < 2 ? stuck + 1 : 0;
      if (stuck > 20) Object.assign(wish, { x: wish.x - wish.z, z: wish.z + wish.x });
      return { move: wish, beam: beamOn };
    };
    if (t.phase === 'invited') return go({ x: 0, z: 0 });
    if (t.phase === 'doomed') {
      const way = near(t.airlocks)!;
      return go({ x: way.x * 1.4, z: way.z * 1.4 });
    }
    if (rest > 0) return { ...IDLE, beam: false };
    if (beam.target) return { ...IDLE, beam: !beam.blocked };
    // One at a time: those that are cracked already come first.
    const shut = near(t.airlocks.filter((a) => a.openSec === null && a.hits > 0)) ?? near(t.airlocks.filter((a) => a.openSec === null));
    const cans = cargo.filter((c) => c.prop).length;
    const loose = near(items.filter((i) => i.kind === 'prop' && dist2d(i.pos, ship.pos) < 90).map((i) => i.pos));
    const full = cargo.reduce((sum, c) => sum + c.massKg, 0) + 110 > ship.stats.capacityKg;
    const foe = near(items.filter((i) => i.kind === 'person' && i.npc.archetype !== 'acolyte' && i.npc.mode === 'walking' && dist2d(i.pos, ship.pos) < 9).map((i) => i.pos));
    if (foe && cargo.filter((c) => c.guard).length < guards && ship.stats.capacityKg - cargo.reduce((sum, c) => sum + c.massKg, 0) > 280) return go(foe, dist2d(foe, ship.pos) < 2.8 && Math.hypot(ship.vel.x, ship.vel.z) < 6);
    if (shut && cans > 0 && (cans >= 3 || full || !loose || dist2d(loose, ship.pos) > 12)) {
      if (dist2d(shut, ship.pos) < 2.5) {
        pressed = !pressed;
        return { ...IDLE, drop: pressed };
      }
      return go(shut);
    }
    return loose ? go(loose, dist2d(loose, ship.pos) < 2.5 && Math.hypot(ship.vel.x, ship.vel.z) < 6) : go({ x: 0, z: 20 });
  };
}

function play(seed: number, input: (sim: GameSim) => () => InputState, maxSec = 400): { sim: GameSim; events: SimEvent[] } {
  const { upgrades, extras } = trialProgress(11, seed);
  const sim = new GameSim(level, seed, shipStats(upgrades, extras));
  const events: SimEvent[] = [];
  const read = input(sim);
  for (let i = 0; i < maxSec / LOOP.stepSec && sim.status === 'playing'; i++) {
    sim.step(read());
    events.push(...sim.drainEvents());
  }
  return { sim, events };
}


/** Steps with this input until it is so, and returns what happened. */
function until(sim: GameSim, input: () => InputState, done: () => boolean, maxSec = 60): SimEvent[] {
  const events: SimEvent[] = [];
  for (let i = 0; i < maxSec / LOOP.stepSec && !done(); i++) {
    sim.step(input());
    events.push(...sim.drainEvents());
  }
  expect(done()).toBe(true);
  return events;
}
const armed = (sim: GameSim): number => sim.items.filter((i) => i.kind === 'person' && i.npc.archetype !== 'acolyte').length;

describe('the tribute', () => {
  it('comes on night 11, and the city goes on after it', () => {
    expect(landFor(10).level.containment).toBeDefined();
    expect(landFor(11).level.tribute).toBeDefined();
    expect(landFor(12).level.tribute).toBeUndefined();
    expect(landFor(12).level.biome).toBe('urban');
    // It is on no road sign.
    expect(roadPlaceFor(11)).toBe(landFor(12).place);
  });

  it('is a trap that springs in the middle, not before', () => {
    const sim = new GameSim(level, 1, shipStats(trialProgress(11, 1).upgrades, trialProgress(11, 1).extras));
    const t = sim.tribute!;
    const quiet = until(sim, () => IDLE, () => sim.elapsedSec > 5);
    expect(t.phase).toBe('invited');
    expect(quiet.some((e) => e.type === 'shot-fired')).toBe(false);
    const events = until(sim, pilot(sim, 0.5), () => t.phase === 'fight');
    const order = events.map((e) => e.type).filter((e) => e === 'tribute-paid' || e === 'trap-sprung');
    expect(order).toEqual(['tribute-paid', 'trap-sprung']);
    expect(events.some((e) => e.type === 'shot-fired')).toBe(false);
    until(sim, () => IDLE, () => sim.ship.hull < sim.ship.stats.hull);
    sim.dispose();
  });

  it('has more guards than the hold can take', () => {
    const sim = new GameSim(level, 1, shipStats(trialProgress(11, 1).upgrades, trialProgress(11, 1).extras));
    const mass = sim.items.reduce((sum, i) => sum + (i.kind === 'person' && i.npc.archetype !== 'acolyte' ? i.massKg : 0), 0);
    expect(mass).toBeGreaterThan(sim.ship.stats.capacityKg * 1.5);
    sim.dispose();
  });

  it('opens an airlock with two canisters, which sweeps out everyone around it and brings reserves', () => {
    const sim = new GameSim(level, 2, shipStats(trialProgress(11, 2).upgrades, trialProgress(11, 2).extras));
    const events = until(sim, pilot(sim, 0.3), () => blownOpen(sim.tribute!) === 1);
    expect(events.filter((e) => e.type === 'airlock-cracked')).toHaveLength(1);
    const blown = events.find((e) => e.type === 'airlock-blown');
    expect(blown).toMatchObject({ left: 3 });
    expect(blown?.type === 'airlock-blown' && blown.people).toBeGreaterThan(5);
    expect(armed(sim)).toBeGreaterThan(TRIBUTE.reserves.count);
    until(sim, () => IDLE, () => sim.adrift.length > 5);
    sim.dispose();
  });

  it('can be won by an ordinary pilot, who then flies free', () => {
    const { sim, events } = play(3, (s) => pilot(s, 0.5, 2), 150);
    expect(sim.status).toBe('won');
    const story = ['trap-sprung', 'core-failing', 'got-out', 'mothership-exploded'];
    expect(events.map((e) => e.type).filter((e) => story.includes(e))).toEqual(story);
    sim.dispose();
  }, 30000);

  it('is lost by one who only sits there', () => {
    const { sim } = play(3, (s) => { const p = pilot(s, 0.5); return () => (s.tribute!.phase === 'fight' ? IDLE : p()); }, 150);
    expect(sim.status).toBe('lost');
    sim.dispose();
  }, 30000);
});
