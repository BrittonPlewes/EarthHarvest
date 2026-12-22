import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { ARRIVAL, JOURNEY } from '../src/config/journey';
import { CITY_LEVEL, COUNTRYSIDE_LEVEL, FESTIVAL_LEVEL, PROTEST_LEVEL, PROTOTYPE_LEVEL, RODEO_LEVEL } from '../src/config/level';
import { LOOP } from '../src/config/loop';
import { BASE_STATS, CREDITS } from '../src/config/progression';
import { REQUESTS } from '../src/config/requests';
import type { SimEvent } from '../src/core/events';
import { dist2d, type Vec2 } from '../src/core/math';
import { GameSim } from '../src/core/sim';
import { initPhysics } from '../src/physics/physics';
import { earnings, landFor, nightLevel, shipStats } from '../src/systems/progression';
import { updateRequests } from '../src/systems/requests';
import { generateLevel } from '../src/world/generateLevel';
import { hideMothership, wayIn } from '../src/world/journey';
import { nearestOnRoad, roadGap } from '../src/world/road';

beforeAll(initPhysics);
const STILL = { x: 0, z: 0 };
const SEEDS = Array.from({ length: 40 }, (_, i) => i + 1);

describe.each([['desert', nightLevel(PROTOTYPE_LEVEL, 2)], ['festival', nightLevel(FESTIVAL_LEVEL, 3)], ['rodeo', nightLevel(RODEO_LEVEL, 6)], ['protest', nightLevel(PROTEST_LEVEL, 9)], ['valley', nightLevel(COUNTRYSIDE_LEVEL, 5)], ['city', nightLevel(CITY_LEVEL, 8)]] as const)('the way through the %s', (_, base) => {
  it('leads from one end of the road to the other, with the mothership somewhere else each time', () => {
    const places = new Set<string>();
    for (const seed of SEEDS) {
      const level = hideMothership(base, seed);
      const { journey, road, scenery } = generateLevel(level, seed);
      const { start, exit, sign } = journey!;
      expect(start.z).toBeGreaterThan(level.halfSize * 0.9); // the bottom of the map
      expect(exit.z).toBeLessThan(-level.halfSize * 0.9); // and the top
      expect(start.dir.z).toBeLessThan(0);
      for (const p of [start, exit]) {
        expect(nearestOnRoad(road!, p).distance).toBeLessThan(0.01);
        expect(Math.max(Math.abs(p.x), Math.abs(p.z))).toBeLessThan(level.halfSize);
      }
      expect(dist2d(start, level.mothership)).toBeGreaterThan(65); // finding it takes a little search
      expect(dist2d(exit, level.mothership)).toBeGreaterThan(JOURNEY.exitRadius + level.mothership.dockRadius);
      expect(roadGap(road, level.mothership)).toBeGreaterThan(level.mothership.dockRadius);
      expect(roadGap(road, sign)).toBeGreaterThan(1);
      for (const s of scenery) expect(dist2d(s, sign)).toBeGreaterThan(JOURNEY.sign.postGap + 2);
      places.add(`${Math.sign(level.mothership.x)} ${Math.sign(level.mothership.z)}`);
    }
    expect(places.size).toBe(4);
  });
});

describe('coming up the road', () => {
  it('ends exactly where the night starts, without jumps, and begins on land outside the map', () => {
    for (const base of [nightLevel(PROTOTYPE_LEVEL, 2), nightLevel(COUNTRYSIDE_LEVEL, 4)]) {
      for (const seed of SEEDS) {
        const level = hideMothership(base, seed);
        const { journey, road } = generateLevel(level, seed);
        const spotAt = wayIn(road!, journey!.start);
        expect(dist2d(spotAt(0), journey!.start)).toBeLessThan(0.01);
        for (let left = ARRIVAL.distance + ARRIVAL.camera.back; left > -ARRIVAL.camera.lookAhead; left -= 0.5) {
          expect(dist2d(spotAt(left), spotAt(left - 0.5))).toBeLessThan(0.51);
          expect(dist2d(spotAt(left), spotAt(left - 0.5))).toBeGreaterThan(0.4);
        }
        expect(spotAt(ARRIVAL.distance).z).toBeGreaterThan(level.halfSize + 30);
      }
    }
  });
});

describe('a night on the road', () => {
  let sim: GameSim;
  afterEach(() => sim.dispose());
  const run = (seconds: number): SimEvent[] => {
    const events: SimEvent[] = [];
    for (let t = 0; t < seconds; t += LOOP.stepSec) {
      sim.step({ move: STILL, beam: false });
      events.push(...sim.drainEvents());
    }
    return events;
  };
  const goTo = ({ x, z }: Vec2): void => {
    Object.assign(sim.ship.pos, { x, z, y: sim.terrain.heightAt(x, z) + 13 });
    sim.ship.vel = { x: 0, z: 0 };
  };

  it('flies in, gets orders at the mothership, and leaves once the quota is met', () => {
    sim = new GameSim(nightLevel(PROTOTYPE_LEVEL, 2), 4);
    const { start, exit } = sim.layout.journey!;
    expect(dist2d(sim.ship.pos, start)).toBe(0);
    expect(run(0.5)).toContainEqual({ type: 'arrived', place: 'Cactus Junction', remnant: false });
    expect(dist2d(sim.ship.pos, start)).toBeGreaterThan(2); // still rolling in
    expect(sim.briefed).toBe(false);

    goTo(exit);
    expect(run(1).filter((e) => e.type === 'exit-closed')).toEqual([{ type: 'exit-closed', briefed: false }]);
    expect(sim.status).toBe('playing');

    goTo(sim.level.mothership);
    expect(run(1).filter((e) => e.type === 'orders').length).toBe(1);
    expect(sim.briefed).toBe(true);
    goTo(exit);
    expect(run(1)).toContainEqual({ type: 'exit-closed', briefed: true });

    sim.deliveredValue = sim.level.quota;
    run(0.1);
    expect(sim.status).toBe('won');
    expect(sim.leftByRoad).toBe(true);
    expect(sim.extraCredits).toBe(CREDITS.departure);
  });

  it('sends the mothership away once the quota is met and the hold is unloaded', () => {
    sim = new GameSim(nightLevel(PROTOTYPE_LEVEL, 2), 4);
    goTo(sim.level.mothership);
    run(1);
    sim.deliveredValue = sim.level.quota - 1;
    sim.cargo.push({ name: 'Camper', kind: 'person', massKg: 70, value: 5 }, { name: 'Hippie', kind: 'person', massKg: 70, value: 5 });
    // It waits for the last of the hold before it goes.
    const events = run(sim.level.mothership.secPerUnload * 1.5);
    expect(sim.quotaMet).toBe(true);
    expect(events.some((e) => e.type === 'mothership-left')).toBe(false);
    expect(run(sim.level.mothership.secPerUnload * 1.5).filter((e) => e.type === 'mothership-left')).toEqual([{ type: 'mothership-left', next: sim.level.journey!.next, recalled: false }]);
    expect([sim.cargo.length, sim.departed, sim.docked]).toEqual([0, true, false]);
  });

  it('fits upgrades in the middle of a night', () => {
    sim = new GameSim(nightLevel(PROTOTYPE_LEVEL, 2), 4);
    sim.ship.hull = 40;
    sim.ship.vel = { x: 0, z: 0 }; // a cloud has to hold still
    sim.cargo.push({ name: 'Cow', kind: 'animal', massKg: 280, value: 35 });
    const before = sim.load;
    const stats = shipStats({ speed: 1, capacity: 2, beamStrength: 0, beamSteadiness: 0, hull: 1, beamGrip: 0 });
    sim.refit(stats, 'cloud');
    expect(sim.ship.hull).toBe(40 + stats.hull - BASE_STATS.hull);
    expect(sim.load).toBeLessThan(before);
    sim.step({ move: STILL, beam: false, disguise: true });
    expect(sim.disguisedAs?.name).toBe('Cloud');
    sim.refit(stats, 'cloud'); // nothing new, so it stays on
    expect(sim.disguisedAs?.name).toBe('Cloud');
    sim.refit(stats, 'blimp');
    expect(sim.disguisedAs).toBeNull();
  });

  it('still counts at dawn, without the extra for leaving', () => {
    sim = new GameSim(nightLevel(PROTOTYPE_LEVEL, 1), 4);
    sim.deliveredValue = sim.level.quota;
    sim.elapsedSec = sim.level.durationSec - 0.1;
    run(0.2);
    expect([sim.status, sim.leftByRoad, sim.extraCredits]).toEqual(['won', false, 0]);
  });

  it('special requests pay once they are fulfilled', () => {
    sim = new GameSim(nightLevel(PROTOTYPE_LEVEL, 2), 4);
    const cows = REQUESTS.find((r) => r.label === 'Cows')!;
    const diner = REQUESTS.find((r) => r.label === 'Wreck the diner')!;
    sim.requests.splice(0, 9, { def: cows, count: 2, have: 0 }, { def: diner, count: 1, have: 0 });
    goTo(sim.level.mothership);
    for (let i = 0; i < 2; i++) sim.cargo.push({ name: 'Cow', kind: 'animal', massKg: 280, value: 35 });
    expect(run(2).filter((e) => e.type === 'request-done')).toEqual([{ type: 'request-done', label: 'Cows', credits: cows.credits }]);
    expect(sim.extraCredits).toBe(cows.credits);
    sim.town.structures.find((s) => s.item.kind === 'diner')!.wrecked = true;
    expect(updateRequests(sim.requests, sim.delivered, sim.town.structures).map((r) => r.def.label)).toEqual(['Wreck the diner']);
    expect(sim.extraCredits).toBe(cows.credits + diner.credits);
  });

  it.each([[PROTOTYPE_LEVEL, 1, 0], [PROTOTYPE_LEVEL, 2, 1], [PROTOTYPE_LEVEL, 5, 2], [COUNTRYSIDE_LEVEL, 9, 3]] as const)('%o, night %i: %i requests the map has enough for', (base, night, wanted) => {
    for (const seed of [1, 2]) {
      if (seed > 1) sim.dispose(); // the last one is cleaned up by afterEach
      sim = new GameSim(nightLevel(base, night), seed);
      expect(sim.requests.length).toBe(wanted);
      expect(new Set(sim.requests.map((r) => r.def)).size).toBe(wanted);
      for (const { def, count } of sim.requests) {
        const { want } = def;
        const around = 'deliver' in want ? sim.items.filter((i) => i.name === want.deliver).length : sim.town.structures.filter((s) => s.item.kind === want.wreck).length;
        expect(around).toBeGreaterThanOrEqual(count + def.spare);
      }
    }
  });
});

describe('between nights', () => {
  it('the sign names the next place, also across lands', () => {
    expect(nightLevel(PROTOTYPE_LEVEL, 2).journey).toMatchObject({ place: 'Cactus Junction', next: 'The Playa' });
    expect(nightLevel(PROTOTYPE_LEVEL, 3).journey).toMatchObject({ place: 'The Playa', next: 'Harvest Valley' });
    for (let n = 1; n < 30; n++) expect(nightLevel(PROTOTYPE_LEVEL, n).journey!.next).toBe(landFor(n === 9 || n === 10 ? 12 : n + 1).place);
    // The mothership is on no road sign.
    expect(nightLevel(PROTEST_LEVEL, 9).journey).toMatchObject({ next: landFor(12).place, recalled: true, remnant: false });
    // What is left of the hive calls from there.
    expect(nightLevel(PROTOTYPE_LEVEL, 12).journey).toMatchObject({ remnant: true });
  });
  it('extras are only paid for a night that was won', () => {
    expect(earnings(100, 100, true, 65).total).toBe(165);
    expect(earnings(80, 100, false, 65).total).toBe(20);
  });
});
