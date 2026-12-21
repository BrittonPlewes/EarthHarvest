import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { CITY_LEVEL, COUNTRYSIDE_LEVEL, FESTIVAL_LEVEL, PROTEST_LEVEL, PROTOTYPE_LEVEL, RODEO_LEVEL, type LevelConfig } from '../src/config/level';
import { HEAT } from '../src/config/heat';
import { LOOP } from '../src/config/loop';
import { dist2d, limitLength, type Vec2, type Vec3 } from '../src/core/math';
import { GameSim } from '../src/core/sim';
import { PROPS, type PropId } from '../src/config/props';
import { initialTransform, isReachable, type Liftable, type PersonEntity } from '../src/entities/liftable';
import type { Pursuer } from '../src/entities/pursuer';
import type { Structure } from '../src/entities/structure';
import { SHIP } from '../src/config/ship';
import { addBoxBody, initPhysics, rayToGround } from '../src/physics/physics';
import { createRng } from '../src/core/rng';
import { createPerson } from '../src/entities/person';
import { enterShelter } from '../src/systems/npc/hiding';
import type { NpcWorld } from '../src/systems/npc/npcWorld';
import { nightLevel, shipStats, trialProgress } from '../src/systems/progression';
import { reportCall } from '../src/systems/pursuit';
import RAPIER from '@dimforge/rapier3d-compat';
import { around, mesaRadiusAt } from '../src/world/mesaShape';
import { generateLevel } from '../src/world/generateLevel';
import type { Mesa } from '../src/world/terrain';

const STILL = { x: 0, z: 0 };
/** Open ground, for tests that need a clear view and a clear road. */
const withPickup = (chance: number): LevelConfig => {
  const road = PROTOTYPE_LEVEL.road!;
  return { ...PROTOTYPE_LEVEL, road: { ...road, truckStop: { ...road.truckStop!, indoors: [3, 3], pickupChance: chance } } };
};
/** Without a pickup there are no vehicles until the police arrive. */
const NO_PICKUP = withPickup(0);
const OPEN_LEVEL = { ...NO_PICKUP, mesas: [] };
const aboveGround = (p: { pos: Vec3 }): number => p.pos.y - sim.terrain.heightAt(p.pos.x, p.pos.z);
let sim: GameSim;

beforeAll(initPhysics);
afterEach(() => sim.dispose());

const run = (seconds: number, move: Vec2, beam: boolean): void => {
  for (let t = 0; t < seconds; t += LOOP.stepSec) sim.step({ move, beam });
};
const hoverOver = (item: Liftable): void => {
  sim.ship.pos.x = item.pos.x;
  sim.ship.pos.z = item.pos.z;
  sim.ship.vel = { x: 0, z: 0 };
};
const firstPerson = (): PersonEntity => sim.items.find((i) => i.kind === 'person') as PersonEntity;
const firstBox = (): Liftable => sim.items.find((i) => i.kind === 'prop' && i.prop === 'cargoBox')!;

const runUntil = (done: () => boolean, maxSec: number): boolean => {
  for (let t = 0; t < maxSec && !done(); t += LOOP.stepSec) run(LOOP.stepSec / 2, STILL, false);
  return done();
};

describe('abducting', () => {
  it('lifts a person aboard, which makes the ship heavier', () => {
    sim = new GameSim(PROTOTYPE_LEVEL, 1);
    const p = firstPerson();
    hoverOver(p);
    run(6, STILL, true);
    expect(sim.cargo.length).toBeGreaterThan(0);
    expect(sim.items).not.toContain(p);
    expect(sim.load).toBeGreaterThan(0);
  });

  it('drops the target when the ship moves too much, and the person gets back up', () => {
    sim = new GameSim(PROTOTYPE_LEVEL, 1);
    const p = firstPerson();
    hoverOver(p);
    run(1.4, STILL, true);
    expect(p.npc.mode).toBe('lifted');
    expect(aboveGround(p)).toBeGreaterThan(3);
    // Fly toward the middle of the map, so the edge can't stop the ship.
    run(1.5, limitLength({ x: -p.pos.x || 1, z: -p.pos.z }, 1), true);
    expect(sim.drainEvents().map((e) => e.type)).toContain('dropped');
    for (let t = 0; t < 8 && p.npc.mode !== 'walking'; t += LOOP.stepSec) run(LOOP.stepSec, STILL, false);
    expect(p.npc.mode).toBe('walking');
    expect(p.npc.level).toBe('aware');
    expect(aboveGround(p)).toBeGreaterThan(0.5);
    expect(aboveGround(p)).toBeLessThan(1.6);
  });

  it('gets everyone who is dropped back on their feet, also on slopes', () => {
    sim = new GameSim(PROTOTYPE_LEVEL, 1);
    const people = sim.items.filter((i): i is PersonEntity => i.kind === 'person').slice(0, 16);
    const spots = people.map((p, i) => {
      const at = sim.terrain.pushOut({ x: Math.sin(i * 12.9) * 100, z: Math.sin(i * 78.2) * 100 }, 4);
      p.body.lockRotations(false, true);
      p.body.setTranslation({ ...at, y: sim.terrain.heightAt(at.x, at.z) + 9 }, true);
      p.npc.mode = 'falling';
      p.npc.timer = 0;
      return at;
    });
    const stood = new Set<number>();
    for (let t = 0; t < 8; t += LOOP.stepSec) {
      run(LOOP.stepSec / 2, STILL, false);
      people.forEach((p, i) => {
        if (stood.has(i) || p.npc.mode !== 'walking') return;
        stood.add(i);
        expect(dist2d(p.pos, spots[i]!)).toBeLessThan(8);
      });
    }
    expect(stood.size).toBe(people.length);
  });

  it('starts lifting as soon as the beam touches someone', () => {
    sim = new GameSim(PROTOTYPE_LEVEL, 1);
    hoverOver(firstPerson());
    run(LOOP.stepSec, STILL, true);
    expect(sim.beam.phase).toBe('lifting');
  });

  it('lifts several things at once with the multi-beam', () => {
    for (const grip of [0, 2]) {
      const zero = { speed: 0, capacity: 0, beamStrength: 0, beamSteadiness: 0, hull: 0 };
      sim = new GameSim(PROTOTYPE_LEVEL, 1, shipStats({ ...zero, beamGrip: grip }));
      const people = sim.items.filter((i) => i.kind !== 'vehicle').slice(0, 3);
      const at = { x: people[0]!.pos.x, y: people[0]!.pos.y, z: people[0]!.pos.z };
      people.forEach((p, i) => {
        p.body.setTranslation({ x: at.x + i * 0.9, y: at.y + 0.5, z: at.z }, true);
        Object.assign(p.pos, { x: at.x + i * 0.9, z: at.z });
      });
      sim.ship.pos.x = at.x + 0.9;
      sim.ship.pos.z = at.z;
      sim.ship.vel = { x: 0, z: 0 };
      run(0.2, STILL, true);
      expect(sim.beam.held.length).toBe(grip + 1);
      run(12, STILL, true);
      expect(sim.cargo.length).toBeGreaterThanOrEqual(grip === 0 ? 1 : 3);
    }
  });

  it('needs a fresh trigger press after a drop', () => {
    sim = new GameSim(PROTOTYPE_LEVEL, 1);
    const p = firstPerson();
    hoverOver(p);
    run(1.5, STILL, true);
    sim.beam.stability = 0.01;
    sim.ship.vel = { x: 15, z: 0 };
    run(0.1, STILL, true);
    expect(sim.beam.needsRelease).toBe(true);
    hoverOver(p);
    run(0.2, STILL, true);
    expect(sim.beam.phase).toBe('idle');
    run(0.05, STILL, false);
    hoverOver(p);
    run(0.05, STILL, true);
    expect(sim.beam.phase).toBe('lifting');
  });

  it('keeps an item dangling when the hold is full', () => {
    sim = new GameSim(PROTOTYPE_LEVEL, 1);
    sim.cargo.push({ name: 'ballast', kind: 'prop', massKg: 399, value: 0 });
    const box = firstBox();
    hoverOver(box);
    run(8, STILL, true);
    expect(sim.beam.blocked).toBe(true);
    expect(sim.items).toContain(box);
    run(3, STILL, false);
    expect(aboveGround(box)).toBeLessThan(1.5);
  });
});

describe('awareness', () => {
  const people = (): PersonEntity[] => sim.items.filter((i): i is PersonEntity => i.kind === 'person');

  it('worries nobody seriously while the ship is far away', () => {
    sim = new GameSim(PROTOTYPE_LEVEL, 1);
    run(20, STILL, false);
    const far = people().filter((p) => dist2d(p.pos, sim.ship.pos) > 30);
    expect(far.length).toBeGreaterThan(20);
    expect(far.every((p) => ['relaxed', 'curious'].includes(p.npc.level))).toBe(true);
  });

  it('makes people near a hovering ship hide, and come out after it leaves', () => {
    sim = new GameSim(PROTOTYPE_LEVEL, 1);
    const van = sim.shelters.find((s) => s.kind === 'camperVan')!;
    sim.ship.pos.x = van.x;
    sim.ship.pos.z = van.z;
    run(15, STILL, false);
    const inside = people().filter((p) => p.npc.mode === 'hidden');
    const hidden = inside.filter((p) => !p.npc.settled);
    expect(hidden.length).toBeGreaterThan(0);
    for (const s of sim.shelters) {
      expect(s.occupants).toBeLessThanOrEqual(s.capacity);
      expect(s.occupants).toBe(inside.filter((p) => p.npc.shelter === s).length);
    }
    sim.ship.pos.x = sim.level.mothership.x;
    sim.ship.pos.z = sim.level.mothership.z;
    // They calm down little by little: out of hiding first, but still on edge.
    let emerged = 0;
    for (let t = 0; t < 60; t += LOOP.stepSec) {
      const before = hidden.filter((p) => p.npc.mode === 'hidden');
      run(LOOP.stepSec / 2, STILL, false);
      for (const p of before.filter((x) => x.npc.mode !== 'hidden')) {
        emerged++;
        expect(p.npc.level).toBe('suspicious');
        expect(p.npc.nerves).toBeGreaterThan(0.5);
      }
    }
    expect(emerged).toBe(hidden.length);
    expect(sim.shelters.every((s) => s.occupants === 0 || s.kind === 'diner')).toBe(true);
    expect(hidden.every((p) => ['relaxed', 'curious'].includes(p.npc.level))).toBe(true);
  });

  // The ship alone must alarm people, without the beam. A quick fly-by at night should not.
  it.each([
    ['sunset', 0, 2],
    ['midnight', 0.45, 3.5],
    ['near dawn', 0.9, 1.5],
  ])('takes a camper 6 m from a hovering ship through every stage at %s', (label, progress, withinSec) => {
    sim = new GameSim(PROTOTYPE_LEVEL, 1);
    const p = people().find((x) => x.npc.archetype === 'camper')!;
    sim.items.splice(0, sim.items.length, p);
    sim.elapsedSec = progress * sim.level.durationSec;
    const times: Record<string, number> = {};
    for (let t = 0; t < 30 && times['aware'] === undefined; t += LOOP.stepSec) {
      hoverOver(p);
      sim.ship.pos.x += 6;
      run(LOOP.stepSec / 2, STILL, false);
      times[p.npc.level] ??= t;
    }
    console.log(`${label}: ${Object.entries(times).map(([k, t]) => `${k} ${t.toFixed(1)}s`).join(', ')}`);
    expect(Object.keys(times)).toEqual(['relaxed', 'curious', 'suspicious', 'alarmed', 'aware']);
    expect(times['suspicious']).toBeLessThan(withinSec);
    expect(times['aware']).toBeGreaterThan(withinSec);
  });

  it('lets the ship fly past quickly at midnight without making anyone suspicious', () => {
    sim = new GameSim(PROTOTYPE_LEVEL, 1);
    const p = people().find((x) => x.npc.archetype === 'camper')!;
    sim.items.splice(0, sim.items.length, p);
    sim.elapsedSec = 0.45 * sim.level.durationSec;
    for (let d = -30; d <= 30; d += 20 * LOOP.stepSec) {
      hoverOver(p);
      sim.ship.pos.x += d;
      run(LOOP.stepSec / 2, STILL, false);
      expect(['relaxed', 'curious']).toContain(p.npc.level);
    }
  });

  it('bothers hippies far less than campers', () => {
    const panicAfter = (archetype: string): number => {
      sim = new GameSim(OPEN_LEVEL, 1);
      const p = people().find((x) => x.npc.archetype === archetype)!;
      sim.items.splice(0, sim.items.length, p);
      let t = 0;
      for (; t < 60 && p.npc.level !== 'aware'; t += LOOP.stepSec) {
        hoverOver(p);
        sim.ship.pos.x += 6;
        run(LOOP.stepSec / 2, STILL, false);
      }
      return t;
    };
    const camper = panicAfter('camper');
    sim.dispose();
    const hippie = panicAfter('hippie');
    console.log(`panic after: camper ${camper.toFixed(1)} s, hippie ${hippie.toFixed(1)} s`);
    expect(hippie).toBeGreaterThan(camper * 2.5);
  });

  it('draws curious hippies toward the ship', () => {
    sim = new GameSim(OPEN_LEVEL, 1);
    const p = people().find((x) => x.npc.archetype === 'hippie')!;
    sim.items.splice(0, sim.items.length, p);
    hoverOver(p);
    sim.ship.pos.x += 9;
    p.npc.awareness = 0.25;
    run(5, STILL, false);
    expect(dist2d(p.pos, sim.ship.pos)).toBeLessThan(6);
  });

  it('lets panicking truckers reach a truck or the diner, and call it in', () => {
    let hid = 0;
    let total = 0;
    for (let seed = 1; seed <= 4; seed++) {
      if (seed > 1) sim.dispose(); // the last one is cleaned up by afterEach
      sim = new GameSim(PROTOTYPE_LEVEL, seed);
      const truckers = people().filter((p) => p.npc.archetype === 'trucker' && !p.npc.settled);
      sim.items.splice(0, sim.items.length, ...truckers);
      const inside = new Set<number>();
      for (let t = 0; t < 12; t += LOOP.stepSec) {
        for (const p of truckers) if (!inside.has(p.id)) Object.assign(p.npc, { awareness: 1, level: 'aware' });
        run(LOOP.stepSec / 2, STILL, false);
        for (const p of truckers) if (p.npc.mode === 'hidden') inside.add(p.id);
      }
      hid += inside.size;
      total += truckers.length;
      expect(sim.pursuit.heat).toBeGreaterThan(0);
    }
    console.log(`truckers who made it inside: ${hid} of ${total}`);
    expect(hid / total).toBeGreaterThan(0.75); // 76% to 100% of them, depending on the maps
  });

  it('cannot beam up someone in hiding', () => {
    sim = new GameSim(PROTOTYPE_LEVEL, 1);
    const van = sim.shelters.find((s) => s.kind === 'camperVan')!;
    const p = firstPerson();
    sim.items.splice(0, sim.items.length, p);
    p.body.setTranslation({ x: van.x + 4, y: van.y + 1, z: van.z + 4 }, true);
    run(LOOP.stepSec, STILL, false);
    p.npc.awareness = 1;
    p.npc.level = 'aware';
    run(4, STILL, false);
    expect(p.npc.mode).toBe('hidden');
    hoverOver(p);
    run(1, STILL, true);
    expect(sim.beam.phase).toBe('idle');
  });
});

describe('police', () => {
  const emptyDesert = (): void => {
    sim = new GameSim(OPEN_LEVEL, 1);
    sim.items.length = 0;
    sim.ship.pos.x = 30;
    sim.ship.pos.z = 30;
  };
  const types = (): string[] => sim.drainEvents().map((e) => e.type);

  it('are called by someone in hiding', () => {
    sim = new GameSim(NO_PICKUP, 1);
    const p = sim.items.find((i): i is PersonEntity => i.kind === 'person' && i.npc.archetype === 'camper')!;
    sim.items.splice(0, sim.items.length, p);
    const tent = sim.shelters.find((s) => s.kind === 'tent')!;
    enterShelter(p, tent, { emit: () => {} } as unknown as NpcWorld); // only `emit` is used here
    run(HEAT.callSec - 0.5, STILL, false);
    expect(sim.pursuit.heat).toBe(0);
    run(1, STILL, false);
    expect(sim.pursuit.heat).toBeGreaterThan(0);
    expect(types()).toContain('called');
    run(1, STILL, false);
    expect(sim.pursuit.pursuers.length).toBe(1);
  });

  it('find and shoot down a ship that just hovers there', () => {
    emptyDesert();
    reportCall(sim.pursuit, sim.ship.pos);
    expect(runUntil(() => sim.status !== 'playing', 140)).toBe(true);
    expect(sim.status).toBe('lost');
    expect(sim.shotDown).toBe(true);
    expect(types()).toEqual(expect.arrayContaining(['pursuer-arrived', 'spotted', 'ship-hit', 'shot-down', 'ended']));
  });

  it('lose a ship that leaves, then give up and drive away', () => {
    emptyDesert();
    reportCall(sim.pursuit, sim.ship.pos);
    expect(runUntil(() => sim.pursuit.pursuers.some((p) => p.mode === 'chasing'), 40)).toBe(true);
    sim.ship.pos.x = sim.level.mothership.x;
    sim.ship.pos.z = sim.level.mothership.z;
    expect(runUntil(() => sim.pursuit.pursuers.length === 0, 100)).toBe(true);
    expect(types()).toContain('lost-them');
  });

  it('only shoot once officers are out of a stopped car', () => {
    emptyDesert();
    reportCall(sim.pursuit, sim.ship.pos);
    expect(runUntil(() => sim.pursuit.bullets.length > 0, 60)).toBe(true);
    const car = sim.pursuit.pursuers.find((p) => p.officers.length > 0)!;
    expect(car.officers.length).toBe(2);
    expect(car.aboard.length).toBe(0);
    expect(Math.abs(car.speed)).toBeLessThan(0.5);
  });

  it('get back in before the car can follow', () => {
    emptyDesert();
    reportCall(sim.pursuit, sim.ship.pos);
    runUntil(() => sim.pursuit.bullets.length > 0, 60);
    const car = sim.pursuit.pursuers.find((p) => p.officers.length > 0)!;
    sim.ship.pos.x -= 70;
    run(LOOP.stepSec, STILL, false);
    expect(car.recalling).toBe(true);
    expect(car.officers.length).toBe(2);
    expect(runUntil(() => car.officers.length === 0, 12)).toBe(true);
    expect(car.aboard.length).toBe(2);
    expect(sim.items.length).toBe(0);
  });

  it('can be abducted, which leaves their car abandoned', () => {
    emptyDesert();
    reportCall(sim.pursuit, sim.ship.pos);
    runUntil(() => sim.pursuit.bullets.length > 0, 60);
    const car = sim.pursuit.pursuers.find((p) => p.officers.length > 0)!;
    for (let i = 0; i < 2; i++) {
      hoverOver(car.officers[0]!.person);
      for (let t = 0; t < 6 && sim.cargo.length === i; t += LOOP.stepSec) {
        sim.ship.hull = SHIP.hull;
        run(LOOP.stepSec / 2, STILL, true);
      }
      run(LOOP.stepSec / 2, STILL, false);
    }
    expect(sim.cargo.map((c) => c.name)).toEqual(['Police officer', 'Police officer']);
    expect(car.mode).toBe('abandoned');
  });

  it('cannot hurt a docked ship, which gets repaired', () => {
    sim = new GameSim(PROTOTYPE_LEVEL, 1);
    sim.items.length = 0;
    sim.ship.hull = 50;
    sim.pursuit.heat = 1;
    run(30, STILL, false);
    expect(sim.ship.hull).toBe(SHIP.hull);
  });

  it('miss a ship that keeps moving more often than one that stays still', () => {
    const hitsWhile = (move: (t: number) => Vec2): number => {
      emptyDesert();
      reportCall(sim.pursuit, sim.ship.pos);
      runUntil(() => sim.pursuit.pursuers.some((p) => p.mode === 'chasing'), 40);
      let damage = 0;
      for (let t = 0; t < 20; t += LOOP.stepSec) {
        sim.ship.hull = SHIP.hull;
        run(LOOP.stepSec / 2, move(t), false);
        damage += SHIP.hull - sim.ship.hull;
      }
      sim.dispose();
      return damage;
    };
    const still = hitsWhile(() => STILL);
    const circling = hitsWhile((t) => ({ x: Math.cos(t * 1.6), z: Math.sin(t * 1.6) }));
    console.log(`damage in 20 s: still ${still}, circling ${circling}`);
    expect(circling).toBeLessThan(still * 0.6);
    emptyDesert();
  });
});

describe('militia', () => {
  const pickup = (): Pursuer => sim.pursuit.pursuers.find((p) => p.def === 'pickup')!;
  const diner = (): (typeof sim.shelters)[number] => sim.shelters.find((s) => s.kind === 'diner')!;
  const types = (): string[] => sim.drainEvents().map((e) => e.type);
  const militia = (): PersonEntity[] => sim.items.filter((i): i is PersonEntity => i.kind === 'person' && i.npc.archetype === 'militia');
  /** Three truckers are having dinner, and a camper is about to run in. The ship is far away. */
  const setUp = (level: LevelConfig, seed = 1): PersonEntity => {
    sim = new GameSim(level, seed);
    const runner = sim.items.find((i): i is PersonEntity => i.kind === 'person' && i.npc.archetype === 'camper')!;
    const guests = sim.items.filter((i) => i.kind === 'person' && i.npc.settled);
    expect(guests.length).toBe(3);
    sim.items.splice(0, sim.items.length, runner, ...guests);
    return runner;
  };
  const runIn = (p: PersonEntity): void => enterShelter(p, diner(), { emit: () => {} } as unknown as NpcWorld);

  it('stays inside as long as nobody runs in', () => {
    setUp(withPickup(1));
    run(20, STILL, false);
    expect(militia()).toEqual([]);
    expect(pickup().mode).toBe('parked');
    expect(diner().occupants).toBe(3);
  });

  it('climbs into the pickup and sets off when someone runs in', () => {
    for (let seed = 1; seed <= 4; seed++) {
      if (seed > 1) sim.dispose(); // the last one is cleaned up by afterEach
      const runner = setUp(withPickup(1), seed);
      const truck = pickup();
      runIn(runner);
      run(3, STILL, false);
      expect(militia()).toEqual([]); // still getting ready
      run(14, STILL, false);
      expect(types()).toEqual(expect.arrayContaining(['militia-rallying', 'militia-formed']));
      expect(truck.aboard.length).toBe(3);
      expect(truck.mode).toBe('searching');
      expect(truck.speed).toBeGreaterThan(3);
      expect(diner().occupants).toBeLessThan(2); // only the one who ran in, at most
    }
  });

  it('needs several truckers and a pickup', () => {
    runIn(setUp(NO_PICKUP));
    run(8, STILL, false);
    expect(types()).not.toContain('militia-rallying');
    sim.dispose();
    const runner = setUp(withPickup(1));
    sim.items.splice(2); // leaves the runner and one trucker
    runIn(runner);
    run(8, STILL, false);
    expect(types()).not.toContain('militia-rallying');
  });

  it('is stopped by lifting the pickup away in time', () => {
    const runner = setUp(withPickup(1));
    runIn(runner);
    run(1, STILL, false);
    hoverOver(pickup());
    run(7, STILL, true);
    expect(pickup().air).toBe('lifted');
    expect(militia()).toEqual([]);
    run(4, STILL, true);
    expect(types()).toEqual(expect.arrayContaining(['militia-foiled', 'called'])); // so the police come after all
    expect(sim.pursuit.heat).toBeGreaterThan(0);
  });

  it('never sets off if the diner is wrecked while it gets ready', () => {
    runIn(setUp(withPickup(1)));
    run(1, STILL, false);
    const place = sim.town.structures.find((s) => s.item.kind === 'diner')!;
    place.health = 1;
    const { name, massKg, value, half } = PROPS.cargoBox;
    const body = addBoxBody(sim.world, { ...place.pos, y: place.pos.y + SHIP.altitude }, 0, half, massKg);
    sim.items.push({ kind: 'prop', id: 900, prop: 'cargoBox', name, massKg, value, body, ...initialTransform(body) });
    run(12, STILL, false);
    expect(place.wrecked).toBe(true);
    expect(types()).not.toContain('militia-formed');
    expect(militia()).toEqual([]);
    expect(pickup().mode).toBe('parked');
    expect(sim.pursuit.policeHeld).toBe(false);
  });

  it('comes instead of the police, who only take over once it is gone', () => {
    const runner = setUp(withPickup(1));
    const police = (): number => sim.pursuit.pursuers.filter((p) => p.tier !== null).length;
    runIn(runner);
    run(16, STILL, false);
    expect(types()).not.toContain('called');
    expect(sim.pursuit.heat).toBe(0);
    // Calls from elsewhere have to wait too.
    reportCall(sim.pursuit, sim.ship.pos);
    sim.pursuit.heat = 0.6;
    run(10, STILL, false);
    expect(police()).toBe(0);
    pickup().mode = 'leaving';
    run(2, STILL, false);
    expect(police()).toBeGreaterThan(0);
  });

  /** The militia, in its pickup and after the ship, which hovers on open ground. */
  const onTheHunt = (): Pursuer => {
    const runner = setUp({ ...withPickup(1), mesas: [], response: [] });
    const truck = pickup();
    runIn(runner);
    run(10, STILL, false);
    expect(runUntil(() => truck.aboard.length === 3, 12)).toBe(true);
    const away = { x: -Math.sign(truck.pos.x) * 20, z: 0 };
    Object.assign(sim.ship.pos, { x: truck.pos.x + away.x, z: truck.pos.z });
    expect(runUntil(() => truck.mode === 'chasing', 12)).toBe(true);
    return truck;
  };

  it('shoots from the back of the pickup while it keeps driving', () => {
    const truck = onTheHunt();
    sim.drainEvents();
    let shots = 0;
    let onTheMove = 0;
    let damage = 0;
    for (let t = 0; t < 20; t += LOOP.stepSec) {
      sim.ship.hull = SHIP.hull;
      run(LOOP.stepSec / 2, STILL, false);
      damage += SHIP.hull - sim.ship.hull;
      const fired = types().filter((e) => e === 'shot-fired').length;
      shots += fired;
      if (Math.abs(truck.speed) > 3) onTheMove += fired;
    }
    console.log(`pickup in 20 s: ${shots} shots, ${onTheMove} on the move, ${damage} damage`);
    expect(shots).toBeGreaterThan(6);
    expect(onTheMove).toBeGreaterThan(shots * 0.7);
    expect(damage).toBeGreaterThan(0);
    expect(truck.officers).toEqual([]); // nobody had to get out
    expect(truck.aboard.length).toBe(3);
  });

  it('loses its gunners for a while when the pickup is hit hard', () => {
    const truck = onTheHunt();
    const ids = truck.aboard.map((r) => r.id);
    sim.ship.hull = SHIP.hull;
    hoverOver(truck);
    sim.drainEvents();
    const height = (): number => truck.pos.y - sim.terrain.heightAt(truck.pos.x, truck.pos.z);
    for (let t = 0; t < 8 && height() < 5; t += LOOP.stepSec) run(LOOP.stepSec / 2, STILL, true);
    expect(truck.air).toBe('lifted');
    expect(truck.aboard.length).toBe(3); // they hang on, too busy to shoot
    expect(types()).not.toContain('shot-fired');
    run(LOOP.stepSec, STILL, false);
    expect(runUntil(() => truck.officers.length === 2, 5)).toBe(true);
    expect(truck.aboard.map((r) => r.id)).toEqual(ids.slice(0, 1)); // the driver stays put
    expect(militia().map((m) => m.id).sort()).toEqual(ids.slice(1).sort());
    expect(truck.health).toBeGreaterThan(0);
    expect(runUntil(() => truck.aboard.length === 3, 25)).toBe(true);
  });

  it('shoots, and goes home after losing the ship', () => {
    const runner = setUp({ ...withPickup(1), mesas: [], response: [] });
    hoverOver(pickup());
    sim.ship.pos.x += 5;
    runIn(runner);
    run(22, STILL, false); // they climb in first, then open fire
    expect(sim.ship.hull).toBeLessThan(SHIP.hull);
    expect(sim.ship.hull).toBeGreaterThan(0);
    Object.assign(sim.ship.pos, { x: sim.level.mothership.x, z: sim.level.mothership.z });
    run(100, STILL, false);
    expect(sim.pursuit.pursuers).toEqual([]);
  });
});

describe('the hunt in the valley', () => {
  /** Midnight, nobody around to call, and everybody is this worked up. */
  const setUp = (heat: number, seed = 1): void => {
    sim = new GameSim(COUNTRYSIDE_LEVEL, seed);
    sim.items.splice(0, sim.items.length);
    sim.elapsedSec = sim.level.durationSec * 0.45;
    sim.pursuit.heat = heat;
    sim.pursuit.lastKnown = { x: -25, z: -25 };
  };
  const out = (def: string): Pursuer[] => sim.pursuit.pursuers.filter((p) => p.def === def && p.mode !== 'parked');
  const types = (): string[] => sim.drainEvents().map((e) => e.type);
  const keepHot = (seconds: number, heat: number): void => {
    for (let t = 0; t < seconds; t += 0.5) {
      sim.pursuit.heat = heat;
      run(0.49, STILL, false);
    }
  };

  it('brings out farmers in their own trucks, from out of sight', () => {
    setUp(0.5);
    const parked = sim.pursuit.pursuers.filter((p) => p.def === 'farmTruck');
    expect(parked.length).toBeGreaterThan(1);
    expect(runUntil(() => out('farmTruck').length === 1, 12)).toBe(true);
    const truck = out('farmTruck')[0]!;
    expect(parked).toContain(truck);
    expect(dist2d(truck.pos, sim.ship.pos)).toBeGreaterThan(40);
    expect(truck.aboard.length).toBe(3);
    expect(types()).toContain('militia-formed');
    run(4, STILL, false);
    expect(truck.speed).toBeGreaterThan(3);
  });

  it('has no militia once there are no trucks left', () => {
    setUp(0.5);
    for (const p of sim.pursuit.pursuers) p.mode = 'wrecked';
    keepHot(20, 0.7);
    expect(out('farmTruck').every((p) => p.mode === 'wrecked')).toBe(true);
    expect(types()).not.toContain('militia-formed');
    expect(out('patrolCar').length).toBe(1);
  });

  it('warns that the FBI is coming, well before it gets here', () => {
    setUp(1);
    keepHot(10, 1);
    expect(types().filter((t) => t === 'fbi-called').length).toBe(1);
    expect(out('fbiCar')).toEqual([]);
    keepHot(22, 1);
    expect(out('fbiCar').length).toBe(2);
  });

  it('has an FBI that searches different places, and comes together once one of them sees the ship', () => {
    setUp(1);
    keepHot(34, 1);
    const [a, b] = out('fbiCar') as [Pursuer, Pursuer];
    expect([a.mode, b.mode]).toEqual(['searching', 'searching']);
    expect(dist2d(a.goal, b.goal)).toBeGreaterThan(20);
    // The ship shows itself next to one of them, far from the other.
    const far = { x: 70, z: 70 };
    a.body.setTranslation({ x: 60, y: sim.terrain.heightAt(60, 70) + 1, z: 70 }, true);
    b.body.setTranslation({ x: -70, y: sim.terrain.heightAt(-70, 70) + 1, z: 70 }, true);
    Object.assign(sim.ship.pos, far);
    sim.ship.hull = 1e6;
    const dark = sim.exposure;
    expect(runUntil(() => a.mode === 'chasing', 4)).toBe(true);
    run(0.1, STILL, false);
    expect(sim.exposure).toBeGreaterThan(dark + 0.2); // caught in the searchlight
    expect(b.mode).toBe('searching');
    expect(dist2d(b.goal, sim.ship.pos)).toBeLessThan(20);
    expect(runUntil(() => b.mode === 'chasing', 20)).toBe(true);
  });
});

describe('patrol cars find their way', () => {
  /** An empty map in the morning, with a call about the ship, which hangs still in the open. */
  const call = (level: LevelConfig, seed: number): void => {
    sim = new GameSim(level, seed);
    for (const i of sim.items.splice(0)) sim.world.removeRigidBody(i.body);
    sim.elapsedSec = sim.level.durationSec * 0.75;
    Object.assign(sim.ship.pos, { x: 30, z: 0, y: sim.terrain.heightAt(30, 0) + SHIP.altitude });
    run(LOOP.stepSec / 2, STILL, false); // until then, the cars' feelers find nothing
    reportCall(sim.pursuit, sim.ship.pos);
    run(LOOP.stepSec / 2, STILL, false);
  };
  const driving = (): Pursuer | undefined => sim.pursuit.pursuers.find((p) => p.mode !== 'parked');

  it('never start out inside a mesa', () => {
    for (let seed = 1; seed <= 40; seed++) {
      if (seed > 1) sim.dispose(); // the last one is cleaned up by afterEach
      call(PROTOTYPE_LEVEL, seed);
      const { x, z } = driving()!.pos;
      expect(dist2d({ x, z }, sim.terrain.pushOut({ x, z }, 1))).toBeLessThan(0.01);
    }
  }, 20_000);

  // On these maps they used to start in a mesa or a paddock, or get wedged at a campfire or a rock.
  it.each([
    ['open', OPEN_LEVEL, 3],
    ['valley', COUNTRYSIDE_LEVEL, 20],
    ...[12, 14, 23, 30].map((seed) => ['desert', PROTOTYPE_LEVEL, seed] as const),
  ] as const)('reach the ship (%s)', (_, level, seed) => {
    call(level, seed);
    let t = 0;
    for (; t < 40 && driving()?.mode !== 'chasing'; t += LOOP.stepSec) run(LOOP.stepSec / 2, STILL, false);
    expect(t).toBeLessThan(40);
  }, 10_000);
});

describe('lifting and wrecking police cars', () => {
  /** A car with its crew inside, right below the ship. */
  const carAt = (x: number, z: number, level: LevelConfig = OPEN_LEVEL): Pursuer => {
    sim = new GameSim(level, 1);
    sim.items.length = 0;
    reportCall(sim.pursuit, { x, z });
    run(LOOP.stepSec / 2, STILL, false);
    const car = sim.pursuit.pursuers[0]!;
    sim.pursuit.heat = 0.12; // enough to keep it around, not to send more
    place(car, x, z);
    return car;
  };
  const place = (e: Liftable, x: number, z: number, above = 0.75): void => {
    e.body.setTranslation({ x, y: sim.terrain.heightAt(x, z) + above, z }, true);
    e.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    e.pos = e.body.translation();
    Object.assign(sim.ship.pos, { x, y: sim.terrain.heightAt(x, z) + SHIP.altitude, z });
    sim.ship.vel = { x: 0, z: 0 };
  };
  const addProp = (prop: PropId): Liftable => {
    const { name, massKg, value, half } = PROPS[prop];
    const body = addBoxBody(sim.world, { x: 0, y: 60, z: 0 }, 0, half, massKg);
    const item: Liftable = { kind: 'prop', id: 900 + sim.items.length, prop, name, massKg, value, body, ...initialTransform(body) };
    sim.items.push(item);
    return item;
  };
  const types = (): string[] => sim.drainEvents().map((e) => e.type);
  const liftToHatch = (): number => {
    let t = 0;
    for (; t < 15 && !sim.beam.blocked; t += LOOP.stepSec) {
      sim.ship.hull = SHIP.hull;
      run(LOOP.stepSec / 2, STILL, true);
    }
    return t;
  };

  it('a car rises to the ship but never fits aboard, and slows the ship', () => {
    const car = carAt(30, 30);
    const seconds = liftToHatch();
    console.log(`lifting a car takes ${seconds.toFixed(1)} s`);
    expect(seconds).toBeLessThan(9);
    expect(car.air).toBe('lifted');
    expect(sim.cargo.length).toBe(0);
    expect(types()).toContain('too-heavy');
    run(2.5, { x: -1, z: 0 }, true);
    expect(car.air).toBe('lifted'); // can be carried along at full speed
    expect(Math.abs(sim.ship.vel.x)).toBeGreaterThan(5);
    expect(Math.abs(sim.ship.vel.x)).toBeLessThanOrEqual(SHIP.haulSpeed + 0.01);
    expect(dist2d(car.pos, sim.ship.pos)).toBeLessThan(4);
  });

  it('a drop from high up wrecks it, and the crew climbs out dazed', () => {
    const car = carAt(30, 30);
    liftToHatch();
    run(1.6, STILL, false);
    expect(car.mode).toBe('wrecked');
    expect(car.officers.length).toBe(2);
    for (const o of car.officers) expect(['falling', 'dazed']).toContain(o.person.npc.mode);
    expect(types()).toContain('vehicle-wrecked');
    sim.ship.pos.x -= 90;
    run(5, STILL, false);
    for (const o of car.officers) {
      expect(o.person.npc.mode).toBe('walking');
      expect(aboveGround(o.person)).toBeLessThan(1.6);
    }
    expect(aboveGround(car)).toBeLessThan(2);
  });

  it('a drop from high up wrecks it on nearly any slope', () => {
    let wrecked = 0;
    for (let i = 0; i < 12; i++) {
      if (i > 0) sim.dispose(); // the last one is cleaned up by afterEach
      const x = Math.sin(i * 12.9) * 120;
      const z = Math.sin(i * 78.2) * 120;
      const car = carAt(x, z);
      place(car, x, z, 11);
      sim.ship.pos.y += 2;
      liftToHatch();
      run(1.6, STILL, false);
      if (car.mode === 'wrecked') wrecked++;
    }
    expect(wrecked).toBeGreaterThanOrEqual(11); // of 12. On some maps one of them slides down a steep side
  });

  it('a drop from low down only shakes it, and it drives on', () => {
    const car = carAt(30, 30);
    run(1.2, STILL, true);
    expect(aboveGround(car)).toBeGreaterThan(1.5);
    run(4, STILL, false);
    expect(car.mode).not.toBe('wrecked');
    expect(car.loose).toBe(false);
    sim.ship.pos.x -= 40;
    const from = { ...car.pos };
    reportCall(sim.pursuit, sim.ship.pos);
    run(8, STILL, false);
    expect(dist2d(from, car.pos)).toBeGreaterThan(8);
  });

  it('a car dropped on a mesa is stranded there, and cannot hurt anyone', () => {
    const car = carAt(0, 0, NO_PICKUP);
    const mesa = sim.terrain.mesas.filter((m) => m.height < 8).sort((a, b) => b.radius - a.radius)[0]!;
    place(car, mesa.x, mesa.z, mesa.height + 1);
    sim.ship.pos.y = mesa.top + 9;
    liftToHatch();
    run(3, STILL, false);
    expect(car.mode).toBe('stranded');
    expect(types()).toContain('vehicle-stranded');
    const { x, y, z } = car.pos;
    sim.ship.hull = SHIP.hull;
    sim.pursuit.pursuers.splice(1);
    run(12, STILL, false);
    expect(dist2d(car.pos, { x, z })).toBeLessThan(0.5);
    expect(Math.abs(car.pos.y - y)).toBeLessThan(0.3);
    expect(car.aboard.length).toBe(2);
  });

  it.each([
    ['crate', 20, 70],
    ['cargoBox', 0, 0],
  ] as const)('a %s dropped on a car damages it', (prop, low, high) => {
    const car = carAt(30, 30);
    const item = addProp(prop);
    item.body.setTranslation({ x: 30, y: sim.ship.pos.y - 1.8, z: 30 }, true);
    for (let t = 0; t < 1.4; t += LOOP.stepSec) {
      if (car.health === 100) place(car, 30, 30);
      run(LOOP.stepSec / 2, STILL, false);
    }
    console.log(`${prop}: car health ${car.health.toFixed(0)}`);
    expect(car.health).toBeGreaterThanOrEqual(low);
    expect(car.health).toBeLessThanOrEqual(high);
  });

  it('a car dropped on another car wrecks both', () => {
    const a = carAt(30, 30);
    liftToHatch();
    sim.pursuit.heat = 0.6;
    sim.pursuit.dispatchSec = 0;
    run(LOOP.stepSec / 2, STILL, true);
    const b = sim.pursuit.pursuers.find((p) => p !== a)!;
    for (let t = 0; t < 1.5; t += LOOP.stepSec) {
      if (b.health === 100) {
        b.body.setTranslation({ x: 30, y: sim.terrain.heightAt(30, 30) + 0.75, z: 30 }, true);
        b.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      }
      run(LOOP.stepSec / 2, STILL, false);
    }
    expect([a.mode, b.mode]).toEqual(['wrecked', 'wrecked']);
  });
});

describe('wrecking', () => {
  type Kind = Structure['item']['kind'];
  const find = (kind: Kind): Structure => sim.town.structures.find((s) => s.item.kind === kind)!;
  const types = (): string[] => sim.drainEvents().map((e) => e.type);
  /** Drops something onto a structure from the height of the ship. The ship itself stays far away. */
  const dropOn = (s: Structure, prop: PropId): Liftable => {
    const { name, massKg, value, half } = PROPS[prop];
    const body = addBoxBody(sim.world, { ...s.pos, y: s.pos.y + SHIP.altitude - 2.5 - half }, 0, half, massKg);
    const item: Liftable = { kind: 'prop', id: 900 + sim.items.length, prop, name, massKg, value, body, ...initialTransform(body) };
    sim.items.push(item);
    run(1.6, STILL, false);
    return item;
  };
  const clear = (level: LevelConfig = OPEN_LEVEL): void => {
    sim = new GameSim(level, 1);
    for (const i of sim.items.splice(0)) sim.world.removeRigidBody(i.body);
  };

  it.each([
    ['tent', 'crate', 1],
    ['tepee', 'crate', 1],
    ['camperVan', 'cargoBox', 1],
    ['truck', 'cargoBox', 3],
  ] as const)('a %s takes %s drops: %i', (kind, prop, drops) => {
    clear();
    const s = find(kind);
    for (let i = 1; i <= drops; i++) {
      expect(s.wrecked).toBe(false);
      const item = dropOn(s, prop);
      sim.items.length = 0;
      sim.world.removeRigidBody(item.body);
    }
    expect(s.wrecked).toBe(true);
  });

  it('has lamps around the truck stop, and a crate knocks one out', () => {
    for (let seed = 1; seed <= 3; seed++) {
      if (seed > 1) sim.dispose(); // the last one is cleaned up by afterEach
      sim = new GameSim(OPEN_LEVEL, seed);
      for (const i of sim.items.splice(0)) sim.world.removeRigidBody(i.body);
      const lamps = sim.town.structures.filter((s) => s.item.kind === 'lampPost');
      expect(lamps.length).toBe(5);
      dropOn(lamps[0]!, 'crate');
      expect(lamps.map((l) => l.wrecked)).toEqual([true, false, false, false, false]);
    }
  });

  it('people spot the ship sooner under the lamps, until the lamps are out', () => {
    /** How worried someone 24 m away gets within a few seconds at midnight. */
    const worry = (wreckLamps: boolean): number => {
      clear();
      sim.elapsedSec = 0.45 * sim.level.durationSec;
      for (const l of sim.town.structures) if (wreckLamps && l.item.kind === 'lampPost') l.wrecked = true;
      const diner = find('diner');
      sim.ship.pos.x = diner.pos.x;
      sim.ship.pos.z = diner.pos.z;
      const at = { x: diner.pos.x + 24, z: diner.pos.z };
      const p = createPerson(sim.world, 1, 'camper', { ...at, y: sim.terrain.heightAt(at.x, at.z) }, createRng(1));
      sim.items.push(p);
      let most = 0;
      for (let i = 0; i < 6; i++) {
        run(0.5, STILL, false);
        most = Math.max(most, p.npc.awareness);
      }
      return most;
    };
    const lit = worry(false);
    sim.dispose();
    const dark = worry(true);
    expect(lit).toBeGreaterThan(0.1);
    expect(dark).toBe(0);
  });

  it('a crate only scratches a van, and nothing breaks on its own', () => {
    clear();
    const total = (): number => sim.town.structures.reduce((sum, s) => sum + s.health, 0);
    const before = total();
    run(5, STILL, false);
    expect(total()).toBe(before);
    dropOn(find('camperVan'), 'crate');
    expect(find('camperVan').wrecked).toBe(false);
    expect(total()).toBeLessThan(before);
  });

  it('a police car dropped on the diner wrecks it and throws out the truckers', () => {
    sim = new GameSim({ ...OPEN_LEVEL, road: withPickup(0).road }, 1);
    const guests = sim.items.filter((i): i is PersonEntity => i.kind === 'person' && i.npc.settled);
    sim.items.splice(0, sim.items.length, ...guests);
    const diner = find('diner');
    reportCall(sim.pursuit, { x: 0, z: 0 });
    run(LOOP.stepSec / 2, STILL, false);
    const car = sim.pursuit.pursuers[0]!;
    const { x, z } = diner.pos;
    car.body.setTranslation({ x, y: diner.pos.y + 4.6, z }, true);
    car.pos = car.body.translation();
    Object.assign(sim.ship.pos, { x, y: diner.pos.y + SHIP.altitude, z });
    for (let t = 0; t < 15 && !sim.beam.blocked; t += LOOP.stepSec) run(LOOP.stepSec / 2, STILL, true);
    expect(sim.beam.blocked).toBe(true);
    run(2, STILL, false);
    expect(diner.wrecked).toBe(true);
    expect(sim.shelters.some((s) => s.kind === 'diner')).toBe(false);
    expect(guests.length).toBe(3);
    for (const g of guests) {
      expect(isReachable(g)).toBe(true);
      expect(g.npc.shelter).toBeNull();
      expect(dist2d(g.pos, diner.pos)).toBeLessThan(14);
    }
    run(5, STILL, false);
    for (const g of guests) expect(aboveGround(g)).toBeGreaterThan(0);
  });

  it('throws people out of a crushed tent, ready to be abducted', () => {
    clear();
    const tent = find('tent');
    sim.dispose();
    sim = new GameSim(OPEN_LEVEL, 1);
    const p = sim.items.find((i): i is PersonEntity => i.kind === 'person' && i.npc.archetype === 'camper')!;
    for (const i of sim.items.splice(0)) if (i !== p) sim.world.removeRigidBody(i.body);
    sim.items.push(p);
    const home = find('tent');
    expect(home.item).toEqual(tent.item);
    enterShelter(p, home.shelter!, { emit: () => {} } as unknown as NpcWorld);
    dropOn(home, 'crate');
    expect(p.npc.mode).not.toBe('hidden');
    expect(p.npc.level).toBe('aware');
    expect(sim.shelters).not.toContain(home.shelter);
    hoverOver(p);
    run(6, STILL, true);
    expect(sim.cargo.map((c) => c.name)).toContain('Camper');
  });

  it('one fuel pump sets off the other, and people nearby are knocked over', () => {
    sim = new GameSim(OPEN_LEVEL, 1);
    const p = sim.items.find((i): i is PersonEntity => i.kind === 'person' && i.npc.archetype === 'camper')!;
    for (const i of sim.items.splice(0)) if (i !== p) sim.world.removeRigidBody(i.body);
    sim.items.push(p);
    const pumps = sim.town.structures.filter((s) => s.item.kind === 'fuelPump');
    expect(pumps.length).toBe(2);
    const { x, z } = pumps[0]!.pos;
    p.body.setTranslation({ x: x + 4, y: sim.terrain.heightAt(x + 4, z + 4) + 1, z: z + 4 }, true);
    dropOn(pumps[0]!, 'crate');
    expect(pumps.every((s) => s.wrecked)).toBe(true);
    expect(['falling', 'dazed']).toContain(p.npc.mode);
    expect(types()).toContain('structure-wrecked');
    expect(find('diner').health).toBeLessThan(find('diner').def.health);
    expect(find('diner').wrecked).toBe(false);
  });

  it('drops crates from the hold onto whatever is below, one per press', () => {
    clear();
    const tent = find('tent');
    const crate = { name: 'Crate', kind: 'prop', massKg: 60, value: 4, prop: 'crate' } as const;
    sim.cargo.push({ ...crate }, { ...crate }, { name: 'Camper', kind: 'person', massKg: 70, value: 10 });
    Object.assign(sim.ship.pos, { x: tent.pos.x, z: tent.pos.z });
    run(2, STILL, false);
    for (let t = 0; t < 2; t += LOOP.stepSec) sim.step({ move: STILL, beam: true, drop: true });
    expect(sim.cargo.map((c) => c.name)).toEqual(['Crate', 'Camper']);
    expect(tent.wrecked).toBe(true);
    sim.step({ move: STILL, beam: false, drop: false });
    sim.step({ move: STILL, beam: false, drop: true });
    sim.step({ move: STILL, beam: false, drop: false });
    sim.step({ move: STILL, beam: false, drop: true }); // people stay aboard
    expect(sim.cargo.map((c) => c.name)).toEqual(['Camper']);
  });

  it('alarms people who hear it', () => {
    sim = new GameSim(OPEN_LEVEL, 1);
    const p = sim.items.find((i): i is PersonEntity => i.kind === 'person' && i.npc.archetype === 'camper')!;
    for (const i of sim.items.splice(0)) if (i !== p) sim.world.removeRigidBody(i.body);
    sim.items.push(p);
    const van = sim.town.structures
      .filter((s) => s.item.kind === 'camperVan')
      .sort((a, b) => dist2d(a.pos, p.pos) - dist2d(b.pos, p.pos))[0]!;
    expect(p.npc.level).toBe('relaxed');
    dropOn(van, 'cargoBox');
    expect(p.npc.level).not.toBe('relaxed');
  });
});

describe('level outcome', () => {
  it('is lost at dawn without the quota', () => {
    sim = new GameSim(PROTOTYPE_LEVEL, 1);
    run(PROTOTYPE_LEVEL.durationSec + 0.1, STILL, false);
    expect(sim.status).toBe('lost');
  });

  // A simple bot that flies to the nearest person and hauls them back.
  // It guards the tuning: if numbers change so the quota can't be reached, this fails.
  const flyToward = (goal: Vec2): Vec2 => {
    // Steer around tall rock the way a player would.
    const next = sim.terrain.routeTo(sim.ship.pos, goal, 5);
    return limitLength({ x: (next.x - sim.ship.pos.x) / 8, z: (next.z - sim.ship.pos.z) / 8 }, 1);
  };
  it.each([
    ...[1, 2, 3, 4, 5].map((seed) => ['desert', seed] as const),
    ...[1, 2, 3].map((seed) => ['festival', seed] as const),
    ...[1, 2, 3].map((seed) => ['rodeo', seed] as const),
    ...[1, 2, 3].map((seed) => ['protest', seed] as const),
    ...[1, 2, 3, 4, 5].map((seed) => ['countryside', seed] as const),
    ...[1, 2, 3, 4, 5].map((seed) => ['city', seed] as const),
  ])('is winnable by a simple bot (%s, seed %i)', (land, seed) => {
    sim =
      land === 'desert'
        ? new GameSim(nightLevel(PROTOTYPE_LEVEL, 1), seed)
        : land === 'city'
          ? new GameSim(nightLevel(CITY_LEVEL, 8), seed, shipStats(trialProgress(8, seed).upgrades))
          : land === 'festival'
            ? new GameSim(nightLevel(FESTIVAL_LEVEL, 4), seed, shipStats(trialProgress(4, seed).upgrades))
            : land === 'rodeo'
              ? new GameSim(nightLevel(RODEO_LEVEL, 7), seed, shipStats(trialProgress(7, seed).upgrades))
            : land === 'protest'
              ? new GameSim(nightLevel(PROTEST_LEVEL, 10), seed, shipStats(trialProgress(10, seed).upgrades))
            : new GameSim(nightLevel(COUNTRYSIDE_LEVEL, 5), seed, shipStats(trialProgress(5, seed).upgrades));
    let returning = false;
    while (sim.status === 'playing' && !sim.quotaMet) {
      // Like a player, it heads home with whatever it has once something doesn't fit.
      if (sim.load > 0.8 || sim.ship.hull < 45 || (sim.beam.blocked && !sim.hauling)) returning = true;
      if (sim.cargo.length === 0 && sim.ship.hull > sim.ship.stats.hull - 5) returning = false;
      const people = sim.items.filter((i) => i.kind === 'person' && !i.npc.orders && isReachable(i));
      const goal = returning
        ? sim.level.mothership
        : people.length === 0
          ? sim.ship.pos
          : people.reduce((a, b) => (dist2d(a.pos, sim.ship.pos) < dist2d(b.pos, sim.ship.pos) ? a : b)).pos;
      const d = dist2d(goal, sim.ship.pos);
      const move =
        sim.beam.phase === 'lifting'
          ? STILL
          : flyToward(goal);
      // It isn't interested in cars, so it lets go of any it catches.
      sim.step({ move, beam: !returning && !sim.hauling && (sim.beam.phase === 'lifting' || d < 2.5) });
    }
    const count = (type: string): number => log.filter((e) => e.type === type).length;
    const log = sim.drainEvents();
    console.log(
      `${land} ${seed}: ${sim.quotaMet ? 'met' : sim.shotDown ? 'SHOT DOWN' : 'missed'} at ${sim.elapsedSec.toFixed(0)}s, ` +
        `${sim.deliveredValue}/${sim.level.quota}, ${count('hid')} hid, ${count('called')} calls, ${count('pursuer-arrived')} cars, ${count('ship-hit')} hits`,
    );
    expect(sim.quotaMet).toBe(true);
    // With time to spare it leaves by road; at the last moment, dawn still counts.
    const spare = sim.level.durationSec - sim.elapsedSec;
    while (sim.status === 'playing') sim.step({ move: flyToward(sim.layout.journey!.exit), beam: false });
    expect(sim.status).toBe('won');
    if (spare > 20) expect(sim.leftByRoad).toBe(true);
  }, 20_000); // a whole night takes a while when other tests run at the same time
});

describe('the farm', () => {
  const of = (archetype: string): PersonEntity[] => sim.items.filter((i): i is PersonEntity => i.kind === 'person' && i.npc.archetype === archetype);
  /** A quiet valley at midnight with only these left in it. */
  const only = (...keep: PersonEntity[]): void => {
    sim.items.splice(0, sim.items.length, ...keep);
    sim.elapsedSec = sim.level.durationSec * 0.45;
  };
  /** Puts the ship this far in front of somebody, or behind with a negative distance. */
  const shipAhead = (p: PersonEntity, distance: number): void => {
    Object.assign(sim.ship.pos, { x: p.pos.x + Math.sin(p.npc.yaw) * distance, z: p.pos.z + Math.cos(p.npc.yaw) * distance });
    sim.ship.vel = { x: 0, z: 0 };
  };
  const away = (): void => void Object.assign(sim.ship.pos, { x: -25, z: -25 });

  it('keeps animals calm and in their paddock while nothing happens', () => {
    sim = new GameSim(COUNTRYSIDE_LEVEL, 2);
    const penned = sim.items.filter((i): i is PersonEntity => i.kind === 'person' && i.npc.roam < 3);
    expect(penned.length).toBe(25);
    run(30, STILL, false);
    for (const a of penned) {
      expect(dist2d(a.pos, a.npc.home)).toBeLessThan(7);
      expect(a.npc.level).toBe('relaxed');
    }
  });

  it('gives up its cows, which rise slowly and weigh a lot', () => {
    sim = new GameSim(COUNTRYSIDE_LEVEL, 1);
    const cow = of('cow')[0]!;
    only(cow);
    hoverOver(cow);
    run(3, STILL, true);
    expect(sim.cargo.length).toBe(0);
    run(6, STILL, true);
    expect(sim.cargo).toMatchObject([{ kind: 'animal', name: 'Cow' }]);
    expect(sim.load).toBeGreaterThan(0.6);
  });

  it('puts a dropped cow back on its feet', () => {
    sim = new GameSim(COUNTRYSIDE_LEVEL, 1);
    const cow = of('cow')[0]!;
    only(cow);
    hoverOver(cow);
    run(2.5, STILL, true);
    run(0.1, STILL, false);
    away();
    expect(runUntil(() => cow.npc.mode === 'walking', 8)).toBe(true);
    run(1, STILL, false);
    expect(aboveGround(cow)).toBeGreaterThan(0.6);
    expect(aboveGround(cow)).toBeLessThan(1.1);
    expect(Math.abs(cow.rot.x) + Math.abs(cow.rot.z)).toBeLessThan(0.05);
  });

  it('wakes up its farmer when the animals panic', () => {
    const worry = (spooked: boolean): number => {
      if (spooked) sim.dispose();
      sim = new GameSim(COUNTRYSIDE_LEVEL, 1);
      const [farmer, sheep] = [of('farmer')[0]!, of('sheep')[0]!];
      only(farmer, sheep);
      away();
      sheep.body.setTranslation({ x: farmer.pos.x + 3, y: farmer.pos.y, z: farmer.pos.z }, true);
      if (spooked) sheep.npc.awareness = 1;
      run(2, STILL, false);
      return farmer.npc.awareness;
    };
    expect(worry(false)).toBe(0);
    expect(worry(true)).toBeGreaterThan(0.2);
  });

  it('has farmers who walk their rounds, and see further where their flashlight points', () => {
    sim = new GameSim(COUNTRYSIDE_LEVEL, 1);
    const farmer = of('farmer').find((f) => f.npc.route)!;
    only(farmer);
    away();
    const seen = new Set<number>();
    for (let t = 0; t < 60; t++) {
      run(1, STILL, false);
      seen.add(farmer.npc.route!.next);
    }
    expect(seen.size).toBeGreaterThan(3);
    only(farmer); // turns the clock back to midnight
    sim.lights.length = 0;
    const noticed = (distance: number): boolean => {
      farmer.npc.awareness = 0;
      shipAhead(farmer, distance);
      run(0.2, STILL, false);
      return farmer.npc.awareness > 0;
    };
    expect(noticed(-24)).toBe(false);
    expect(noticed(24)).toBe(true);
  });

  it('has flashlights that make the ship easier to see', () => {
    sim = new GameSim(COUNTRYSIDE_LEVEL, 1);
    const farmer = of('farmer')[0]!;
    only(farmer);
    sim.lights.length = 0;
    shipAhead(farmer, 12);
    const dark = sim.exposure;
    expect(runUntil(() => farmer.npc.shining, 10)).toBe(true);
    expect(sim.exposure).toBeGreaterThan(dark + 0.2);
  });

  it('has armed farmers who aim first, then shoot, and calm down once the ship is gone', () => {
    sim = new GameSim(COUNTRYSIDE_LEVEL, 1);
    const guard = of('armedFarmer')[0]!;
    only(guard);
    shipAhead(guard, 9);
    expect(runUntil(() => guard.npc.gesture === 'aim', 15)).toBe(true);
    expect(sim.pursuit.bullets.length).toBe(0);
    run(1, STILL, false);
    expect(sim.ship.hull).toBe(sim.ship.stats.hull);
    const log: string[] = [];
    run(12, STILL, false);
    log.push(...sim.drainEvents().map((e) => e.type));
    expect(log.filter((t) => t === 'shot-fired').length).toBeGreaterThanOrEqual(2);
    expect(sim.ship.hull).toBeLessThan(sim.ship.stats.hull);
    away();
    run(25, STILL, false);
    sim.drainEvents();
    run(5, STILL, false);
    expect(sim.drainEvents().map((e) => e.type)).not.toContain('shot-fired');
    expect(['relaxed', 'curious']).toContain(guard.npc.level);
  });
});

describe('terrain', () => {
  it('has the same height in physics as in the game', () => {
    sim = new GameSim(PROTOTYPE_LEVEL, 3);
    sim.world.step(); // makes the ground visible to ray casts
    let lowest = Infinity;
    let highest = -Infinity;
    for (let i = 0; i < 400; i++) {
      const x = Math.sin(i * 12.9) * 125;
      const z = Math.sin(i * 78.2) * 125;
      const y = sim.terrain.heightAt(x, z);
      expect(rayToGround(sim.world, x, z)).toBeCloseTo(y, 1);
      lowest = Math.min(lowest, y);
      highest = Math.max(highest, y);
    }
    expect(highest - lowest).toBeGreaterThan(4);
  });

  it('has both mesas to fly over and mesas to fly around', () => {
    for (let seed = 1; seed <= 5; seed++) {
      const { mesas } = generateLevel(PROTOTYPE_LEVEL, seed);
      const tall = mesas.filter((m) => m.height > SHIP.altitude + 4).length;
      const low = mesas.filter((m) => m.height < SHIP.altitude - 4).length;
      expect(tall).toBeGreaterThan(7);
      expect(low).toBeGreaterThan(6);
      expect(tall + low).toBe(mesas.length);
    }
    sim = new GameSim(PROTOTYPE_LEVEL, 1);
  });

  it('lets the ship cross low mesas, and slides it around tall ones without entering them', () => {
    sim = new GameSim(PROTOTYPE_LEVEL, 1);
    sim.items.length = 0;
    const cross = (m: Mesa): boolean => {
      // Slightly off center, so a blocked ship slides past instead of stopping dead.
      Object.assign(sim.ship.pos, { x: m.x - m.radius - 6, z: m.z + 0.5, y: m.base + SHIP.altitude });
      sim.ship.vel = { x: 0, z: 0 };
      let overTop = false;
      for (let t = 0; t < 2.5; t += LOOP.stepSec) {
        run(LOOP.stepSec / 2, { x: 1, z: 0 }, false);
        if (m.height < SHIP.altitude ? dist2d(sim.ship.pos, m) < m.radius * 0.5 : sim.terrain.isSolid(sim.ship.pos)) overTop = true;
      }
      return overTop;
    };
    for (const m of sim.terrain.mesas) expect(cross(m)).toBe(m.height < SHIP.altitude);
  });

  it('has the same rock shapes in physics as in the game', () => {
    sim = new GameSim(PROTOTYPE_LEVEL, 4);
    sim.world.step(); // makes the rock visible to ray casts
    let worst = 0;
    let checked = 0;
    for (const m of sim.terrain.mesas) {
      const widest = Math.max(...Array.from({ length: 16 }, (_, i) => mesaRadiusAt(m, i, m.base)));
      expect(widest).toBeLessThanOrEqual(m.radius + 0.01);
      if (m.height < 15) continue; // hills and cactuses can be in front of low ones
      if (sim.terrain.mesas.some((o) => o !== m && dist2d(o, m) < o.radius + m.radius + 2)) continue; // so can the rest of a group
      checked++;
      // Not exactly along the edges, where rays can slip through.
      for (let a = 0.05; a < Math.PI * 2; a += Math.PI / 8) {
        const y = m.base + m.height * 0.8;
        const far = m.radius + 1;
        const dir = { x: -Math.sin(a), y: 0, z: -Math.cos(a) };
        const ray = new RAPIER.Ray({ x: m.x - dir.x * far, y, z: m.z - dir.z * far }, dir);
        const hit = sim.world.castRay(ray, far, true);
        expect(hit).not.toBeNull();
        worst = Math.max(worst, Math.abs(far - hit!.timeOfImpact - mesaRadiusAt(m, a, y)));
      }
    }
    expect(worst).toBeLessThan(0.35);
    expect(checked).toBeGreaterThan(4);
  });

  it('has arches that the ship can fly through, but not into', () => {
    let arches = 0;
    for (let seed = 1; seed <= 4; seed++) {
      if (seed > 1) sim.dispose(); // the last one is cleaned up by afterEach
      sim = new GameSim(PROTOTYPE_LEVEL, seed);
      sim.items.length = 0;
      for (const arch of sim.terrain.arches) {
        arches++;
        /** Flies straight at a spot `aside` from the middle. Returns how far past the arch it got, and how far it was pushed aside. */
        const fly = (aside: number): { past: number; pushed: number } => {
          const along = { x: -arch.across.z, z: arch.across.x };
          const from = { x: arch.x + along.x * aside - arch.across.x * 7, z: arch.z + along.z * aside - arch.across.z * 7 };
          Object.assign(sim.ship.pos, { ...from, y: arch.base + SHIP.altitude });
          sim.ship.vel = { x: 0, z: 0 };
          sim.ship.climb = 0;
          let pushed = 0;
          for (let t = 0; t < 1.2; t += LOOP.stepSec) {
            run(LOOP.stepSec / 2, { x: arch.across.x, z: arch.across.z }, false);
            const off = (sim.ship.pos.x - from.x) * along.x + (sim.ship.pos.z - from.z) * along.z;
            pushed = Math.max(pushed, Math.abs(off));
            expect(sim.terrain.isSolid(sim.ship.pos)).toBe(false);
          }
          return { past: (sim.ship.pos.x - from.x) * arch.across.x + (sim.ship.pos.z - from.z) * arch.across.z, pushed };
        };
        const through = fly(0);
        expect(through.past).toBeGreaterThan(12);
        expect(through.pushed).toBeLessThan(0.5);
        const leg = fly(arch.radius - 4);
        expect(leg.pushed + (leg.past < 8 ? 1 : 0)).toBeGreaterThan(0.5);
      }
    }
    expect(arches).toBeGreaterThan(5);
  });

  it('lets things slide off the rubble at the foot of a mesa', () => {
    sim = new GameSim(PROTOTYPE_LEVEL, 1);
    sim.items.length = 0;
    const { name, massKg, value, half } = PROPS.crate;
    const dropped = sim.terrain.mesas.filter((m) => m.radius > 8).flatMap((m) =>
      [0.5, 2.1, 3.7, 5.3].map((a, i) => {
        const d = m.radius * around(m.shape.outline, a) * 0.93;
        const at = { x: m.x + Math.sin(a) * d, z: m.z + Math.cos(a) * d };
        const body = addBoxBody(sim.world, { ...at, y: sim.terrain.skinAt(at.x, at.z) + 1.5 }, 0, half, massKg);
        const item: Liftable = { kind: 'prop', id: 900 + sim.items.length + i, prop: 'crate', name, massKg, value, body, ...initialTransform(body) };
        sim.items.push(item);
        return item;
      }),
    );
    run(6, STILL, false);
    // One in about fifty may end up leaning against the rock.
    expect(dropped.length).toBeGreaterThan(20);
    expect(dropped.filter((p) => aboveGround(p) > half * 1.8 + 0.5).length).toBeLessThanOrEqual(1);
  });

  it('keeps people and ship on the map, and nobody falls through the ground', () => {
    sim = new GameSim(PROTOTYPE_LEVEL, 2);
    run(60, STILL, false);
    for (const item of sim.items) {
      expect(aboveGround(item)).toBeGreaterThan(0.2);
      expect(Math.abs(item.pos.x)).toBeLessThan(sim.level.halfSize);
    }
  });

  it('hides the ship from people and police behind tall rock', () => {
    sim = new GameSim(PROTOTYPE_LEVEL, 1);
    const tall = sim.terrain.mesas.find((m) => m.height > 20)!;
    const y = tall.base + 1;
    const ship = { x: tall.x + tall.radius + 4, y: tall.base + SHIP.altitude, z: tall.z };
    expect(sim.terrain.blocks({ x: tall.x - tall.radius - 4, y, z: tall.z }, ship)).toBe(true);
    expect(sim.terrain.blocks({ x: tall.x + tall.radius + 8, y, z: tall.z }, ship)).toBe(false);
  });

  it('gets patrol cars to a reported spot across a map full of rock', () => {
    const times: string[] = [];
    for (let seed = 1; seed <= 4; seed++) {
      if (seed > 1) sim.dispose(); // the last one is cleaned up by afterEach
      sim = new GameSim(NO_PICKUP, seed);
      sim.items.length = 0;
      const target = sim.terrain.pushOut({ x: 50, z: 50 }, 6);
      sim.pursuit.heat = 0.3;
      sim.pursuit.lastKnown = target;
      let t = 0;
      while (t < 60 && !sim.pursuit.pursuers.some((p) => dist2d(p.pos, target) < 14)) {
        sim.pursuit.heat = 0.3;
        run(LOOP.stepSec / 2, STILL, false);
        t += LOOP.stepSec;
      }
      times.push(t.toFixed(0));
      expect(t).toBeLessThan(60);
    }
    console.log(`cars arrive after ${times.join(', ')} s`);
  });

  it('carries the ship and people over hills without jolts', () => {
    sim = new GameSim(OPEN_LEVEL, 1);
    let shipJolt = 0;
    let personJolt = 0;
    let creep = 0;
    const people = sim.items.filter((i): i is PersonEntity => i.kind === 'person');
    const last = new Map<number, { vy: number; mode: string }>();
    let shipVy = 0;
    sim.ship.pos.x = sim.ship.pos.z = -100;
    run(3, STILL, false);
    for (let t = 0; t < 24; t += LOOP.stepSec) {
      const leg = Math.floor(t / 6) % 4;
      const before = { ship: sim.ship.pos.y, people: people.map((p) => ({ ...p.pos })) };
      run(LOOP.stepSec / 2, { x: [1, 0, -1, 0.7][leg]!, z: [0, 1, 0.3, -0.7][leg]! }, false);
      const vy = (sim.ship.pos.y - before.ship) / LOOP.stepSec;
      if (t > 0.1) shipJolt = Math.max(shipJolt, Math.abs(vy - shipVy) / LOOP.stepSec);
      shipVy = vy;
      people.forEach((p, i) => {
        const was = before.people[i]!;
        const v = (p.pos.y - was.y) / LOOP.stepSec;
        const prev = last.get(p.id);
        last.set(p.id, { vy: v, mode: p.npc.mode });
        if (p.npc.mode !== 'walking' || prev?.mode !== 'walking' || t < 0.1) return;
        personJolt = Math.max(personJolt, Math.abs(v - prev.vy));
        if (p.npc.wish.x === 0 && p.npc.wish.z === 0) creep = Math.max(creep, dist2d(p.pos, was) / LOOP.stepSec);
      });
    }
    console.log(`jolts: ship ${shipJolt.toFixed(1)} m/s2, people ${personJolt.toFixed(2)} m/s, creep ${creep.toFixed(2)} m/s`);
    expect(shipJolt).toBeLessThan(15); // steep hills give up to 14. A jitter of half a centimeter would already give 18
    expect(personJolt).toBeLessThan(1.5); // 0.3 to 1.2, depending on the map
  });
});
