import { describe, expect, it } from 'vitest';
import { CATCHES, OBSTACLE_KINDS, RACE } from '../src/config/race';
import { LOOP } from '../src/config/loop';
import { clamp } from '../src/core/math';
import { RaceSim } from '../src/systems/race';
import { planSigns } from '../src/systems/roadSigns';
import { landFor } from '../src/systems/progression';
import { blocksOf, planRace, type RaceObstacle } from '../src/world/raceRoad';

const SEEDS = Array.from({ length: 60 }, (_, i) => i + 1);
const STILL = { move: { x: 0, z: 0 }, beam: false };

/** Where to fly to get past something, staying as low as possible. */
function wayPast(o: RaceObstacle): { x: number; y: number } {
  const { x, y, s } = RACE.ship;
  expect(s).toBeGreaterThan(0);
  for (let up = RACE.bounds.low; up <= RACE.bounds.high; up += 0.25) {
    for (const side of [2, 1, 0, 3, -1, -2, 4, -3, -4, 5, -5, 6, -6, 7, -7]) {
      if (blocksOf(o).every((b) => side + x + 0.4 < b.x[0] || side - x - 0.4 > b.x[1] || up + y + 0.4 < b.y[0] || up - y - 0.4 > b.y[1])) return { x: side, y: up };
    }
  }
  throw new Error(`No way past ${o.kind}`);
}

/** A decent pilot: looks at what comes next, and dives for traffic in between. Returns the time it took. */
function fly(race: RaceSim, greedy = true): number {
  let t = 0;
  for (; !race.done && t < 120; t += LOOP.stepSec) {
    const { ship } = race;
    const next = race.road.obstacles.find((o) => o.s + OBSTACLE_KINDS[o.kind].depth + 2.5 > ship.s);
    const target = race.targets.find((c) => c.lift === null && c.s > ship.s - 2);
    let goal = next ? wayPast(next) : { x: 0, y: 4 };
    if (greedy && target && target.s < ship.s + 60 && !(next && next.s < ship.s + 34)) goal = { x: target.x, y: 4 };
    race.step({
      move: { x: clamp((goal.x - ship.x) / 1.5, -1, 1), z: -clamp((goal.y - ship.y) / 1.5, -1, 1) },
      beam: greedy && !!target && Math.abs(target.s - ship.s) < 5,
    });
  }
  return t;
}

describe('the road between two nights', () => {
  it('has no height that is safe all the way', () => {
    const half = RACE.ship.y;
    for (let y = RACE.bounds.low; y <= RACE.bounds.high; y += 0.05) {
      const blocked = Object.values(OBSTACLE_KINDS).some(({ blocks }) => y + half > blocks[0].y[0] && y - half < blocks[0].y[1] && blocks[0].x[0] < -1);
      expect(blocked, `at ${y.toFixed(2)}`).toBe(true);
    }
  });

  it('is the same each time for one seed, and different for others', () => {
    expect(planRace(5).obstacles).toEqual(planRace(5).obstacles);
    expect(planRace(5).obstacles).not.toEqual(planRace(6).obstacles);
  });

  it('never has the same obstacle twice in a row, and leaves room at both ends', () => {
    for (const seed of SEEDS) {
      const { obstacles } = planRace(seed);
      obstacles.forEach((o, i) => i && expect(o.kind).not.toBe(obstacles[i - 1]!.kind));
      expect(obstacles[0]!.s).toBeGreaterThanOrEqual(RACE.lead);
      expect(obstacles.at(-1)!.s).toBeLessThanOrEqual(RACE.length - RACE.runOut);
    }
  });

  it('always has a way through, at the first pace and at the fastest', () => {
    for (const night of [1, 30]) {
      for (const seed of SEEDS) {
        const race = new RaceSim(seed, night);
        fly(race, false);
        expect(race.done).toBe(true);
        expect(race.crashes, `seed ${seed}`).toBe(0);
        expect(race.bonus).toBe(RACE.cleanBonus);
      }
    }
  });

  it('meets all traffic before the next obstacle, so nothing drives through road works', () => {
    for (const night of [1, 30]) {
      for (const seed of SEEDS.slice(0, 30)) {
        const race = new RaceSim(seed, night);
        const blocks = race.road.obstacles.filter((o) => o.kind === 'roadWorks');
        const from = race.targets.map((t) => t.s);
        while (!race.done) {
          race.safeSec = 1; // straight through everything
          race.step(STILL);
          const through = race.targets.some((t, i) => t.s > race.ship.s && blocks.some((b) => from[i]! < b.s && t.s > b.s - 5));
          if (through) throw new Error(`Traffic reached road works on seed ${seed}`);
        }
      }
    }
  });

  it('takes about 40 seconds and pays a decent pilot well, but not more than a night', () => {
    const times: number[] = [];
    const pay: number[] = [];
    for (const seed of SEEDS) {
      const race = new RaceSim(seed, 3);
      times.push(fly(race));
      pay.push(race.bonus);
    }
    const mean = (list: number[]): number => list.reduce((a, b) => a + b, 0) / list.length;
    expect(mean(times)).toBeGreaterThan(34);
    expect(mean(times)).toBeLessThan(46);
    expect(mean(pay)).toBeGreaterThan(45);
    expect(mean(pay)).toBeLessThan(110);
  });
});

describe('road signs', () => {
  it('name the towns ahead, and hint at strange things at most once', () => {
    let notices = 0;
    for (const seed of SEEDS) {
      const { obstacles } = planRace(seed);
      const signs = planSigns(obstacles, 4, seed);
      expect(signs).toHaveLength(obstacles.filter((o) => o.kind === 'roadSign').length);
      const odd = signs.filter((s) => s.style === 'notice').length;
      expect(odd).toBeLessThanOrEqual(1);
      notices += odd;
      const towns = signs.flatMap((s) => (s.style === 'towns' ? [s.towns] : []));
      for (const [i, list] of towns.entries()) {
        expect(list.map((t) => t.name)).toEqual([4, 5, 6].map((n) => landFor(n).place));
        expect(list[0]!.miles).toBeLessThan(list[1]!.miles);
        if (i > 0) expect(list[0]!.miles).toBeLessThan(towns[i - 1]![0]!.miles); // closer every time
      }
    }
    expect(notices).toBeGreaterThan(0);
    expect(notices).toBeLessThan(SEEDS.length);
  });
});

describe('racing', () => {
  it('snatches what the beam touches, once, and only from low enough', () => {
    const race = new RaceSim(1, 1);
    const t = race.targets[0]!;
    Object.assign(race.ship, { s: t.s, x: t.x, y: RACE.beam.reach + 1 });
    race.step({ ...STILL, beam: true });
    expect(race.snatched).toBe(0);
    Object.assign(race.ship, { s: t.s, y: 4 });
    race.step({ ...STILL, beam: true });
    race.step({ ...STILL, beam: true });
    expect(race.snatched).toBe(1);
    expect(race.credits).toBe(CATCHES[t.kind].credits);
    expect(race.drainEvents()).toEqual([{ type: 'snatched', name: 'Pickup', credits: CATCHES.pickup.credits }]);
  });

  it('snatches one thing after another while the beam is held', () => {
    for (const seed of SEEDS.slice(0, 20)) {
      const race = new RaceSim(seed, 2);
      let reachable = 0;
      while (!race.done) {
        race.safeSec = 1;
        const next = race.targets.find((t) => t.lift === null && t.s > race.ship.s);
        if (next && next.s - race.ship.s < 1) {
          race.ship.x = next.x; // right over everything
          reachable = race.targets.indexOf(next) + 1;
        }
        race.step({ ...STILL, beam: true });
      }
      expect(race.snatched, `seed ${seed}`).toBeGreaterThanOrEqual(reachable * 0.75); // some stand side by side
      expect(race.snatched).toBeGreaterThan(8);
    }
  });

  it('crashes cost some of the bonus and some speed, but never more than there is', () => {
    const race = new RaceSim(1, 1);
    const o = race.road.obstacles[0]!;
    const crashInto = (): void => {
      const { x, y } = blocksOf(o)[0]!;
      Object.assign(race.ship, { s: o.s, x: clamp((x[0] + x[1]) / 2, -8, 8), y: clamp((y[0] + y[1]) / 2, 2.4, 11) });
      race.safeSec = 0;
      race.step(STILL);
    };
    race.credits = RACE.crash.cost + 2;
    const before = race.ship.speed;
    crashInto();
    expect(race.credits).toBe(2);
    expect(race.ship.speed).toBeLessThan(before / 2);
    race.step(STILL); // still inside it, but safe for a moment
    expect(race.crashes).toBe(1);
    crashInto();
    expect(race.credits).toBe(0);
    expect(race.broken.has(o)).toBe(true);
  });
});
