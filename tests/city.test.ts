import { beforeAll, describe, expect, it } from 'vitest';
import { CITY_LEVEL } from '../src/config/level';
import { OBSTACLES, SOLID } from '../src/config/props';
import { dist2d, type Vec2 } from '../src/core/math';
import { GameSim } from '../src/core/sim';
import { initPhysics } from '../src/physics/physics';
import { reportCall } from '../src/systems/pursuit';
import { hideMothership } from '../src/world/journey';
import { generateLevel } from '../src/world/generateLevel';
import { onStreet, routeAlongStreets, streetGap, planStreets } from '../src/world/streets';
import { createRng } from '../src/core/rng';
import { nightLevel } from '../src/systems/progression';

beforeAll(initPhysics);
const STILL = { x: 0, z: 0 };

describe('the city', () => {
  it('has buildings, low and tall, and nothing stands inside one', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const level = hideMothership(nightLevel(CITY_LEVEL, 11), seed);
      const { scenery, backdrop, people, props, vehicles, journey, streets } = generateLevel(level, seed);
      const buildings = scenery.filter((s) => SOLID.includes(s.kind));
      const height = (kind: (typeof SOLID)[number]): number => OBSTACLES[kind].halfHeight * 2;
      expect(buildings.some((b) => height(b.kind) > 13)).toBe(true);
      expect(buildings.filter((b) => height(b.kind) < 9).length).toBeGreaterThan(30);
      expect(backdrop.length).toBeGreaterThan(100);
      const inside = (p: Vec2): boolean =>
        [...buildings, ...backdrop].some((b) => {
          const s = OBSTACLES[b.kind];
          if ('radius' in s) return false;
          const [hx, hz] = Math.abs(Math.sin(b.yaw)) > 0.5 ? [s.halfLength, s.halfWidth] : [s.halfWidth, s.halfLength];
          return Math.abs(p.x - b.x) < hx + 0.3 && Math.abs(p.z - b.z) < hz + 0.3;
        });
      const stops = people.flatMap((p) => p.route?.stops ?? []);
      for (const p of [...people, ...stops, ...props, ...vehicles, journey!.start, journey!.exit, journey!.sign, level.mothership]) expect(inside(p), `${seed} ${p.x} ${p.z}`).toBe(false);
      // Buildings stay off the streets, and parked cars are on them.
      for (const b of buildings) expect(streetGap(streets!, b)).toBeGreaterThan(0);
      for (const v of vehicles) if (streetGap(streets!, v) > 0) expect(inside(v)).toBe(false);
      expect(new Set(people.map((p) => p.archetype)).size).toBeGreaterThanOrEqual(4);
    }
  });

  it('cars find their way along the streets, without cutting through blocks', () => {
    const rng = createRng(4);
    const streets = planStreets({ x: 30, z: -40 }, 220, rng);
    for (let i = 0; i < 40; i++) {
      let pos = onStreet(streets, { x: rng.range(-120, 120), z: rng.range(-120, 120) });
      const goal = onStreet(streets, { x: rng.range(-120, 120), z: rng.range(-120, 120) });
      let yaw = rng.range(0, Math.PI * 2);
      for (let step = 0; step < 400 && dist2d(pos, goal) > 3; step++) {
        const next = routeAlongStreets(streets, pos, yaw, goal);
        const d = dist2d(next, pos);
        const to = { x: pos.x + ((next.x - pos.x) / d) * Math.min(d, 2), z: pos.z + ((next.z - pos.z) / d) * Math.min(d, 2) };
        yaw = Math.atan2(to.x - pos.x, to.z - pos.z);
        pos = to;
        expect(streetGap(streets, pos)).toBeLessThan(2.5); // a little over the curb at corners
      }
      expect(dist2d(pos, goal)).toBeLessThanOrEqual(3);
    }
  });

  it('the police come along the streets and reach the ship', () => {
    let reached = 0;
    for (let seed = 1; seed <= 8; seed++) {
      const sim = new GameSim(CITY_LEVEL, seed);
      sim.elapsedSec = 110;
      const spot = sim.terrain.pushOut({ x: ((seed * 37) % 160) - 80, z: ((seed * 53) % 160) - 80 }, 4);
      Object.assign(sim.ship.pos, spot);
      sim.pursuit.heat = 0.3;
      reportCall(sim.pursuit, sim.ship.pos);
      for (let t = 0; t < 60 * 45 && !sim.pursuit.pursuers.some((p) => p.mode === 'chasing'); t++) {
        sim.step({ move: STILL, beam: false });
        sim.ship.hull = sim.ship.stats.hull;
        for (const p of sim.pursuit.pursuers) if (p.mode !== 'parked') expect(streetGap(sim.layout.streets!, p.pos)).toBeLessThan(3);
      }
      if (sim.pursuit.pursuers.some((p) => p.mode === 'chasing')) reached++;
      sim.dispose();
    }
    expect(reached).toBeGreaterThanOrEqual(7);
  }, 30_000);
});
