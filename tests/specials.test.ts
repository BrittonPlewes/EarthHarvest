import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { ARTIFACTS, FIND_IDS } from '../src/config/finds';
import { COUNTRYSIDE_LEVEL, PROTOTYPE_LEVEL, type LevelConfig } from '../src/config/level';
import { LOOP } from '../src/config/loop';
import { PROPS, type PropId } from '../src/config/props';
import { EXTRA_IDS, EXTRAS } from '../src/config/progression';
import { SPILLS } from '../src/config/spills';
import type { SimEvent } from '../src/core/events';
import { dist2d, type Vec2 } from '../src/core/math';
import { loadGame, parseSave, saveGame, type Store } from '../src/core/save';
import { GameSim } from '../src/core/sim';
import type { PersonEntity, PropEntity } from '../src/entities/liftable';
import { initPhysics } from '../src/physics/physics';
import { nextCrate } from '../src/systems/payload';
import { afterNight, buyExtra, earnings, newProgress, nightLevel, shipStats } from '../src/systems/progression';
import { createVehicle } from '../src/systems/pursuit';
import { generateLevel } from '../src/world/generateLevel';

beforeAll(initPhysics);

const STILL = { x: 0, z: 0 };
const OPEN: LevelConfig = { ...PROTOTYPE_LEVEL, mesas: [] };
const valley = (changes: Partial<LevelConfig['specials']>): LevelConfig => ({ ...COUNTRYSIDE_LEVEL, specials: { ...COUNTRYSIDE_LEVEL.specials, ...changes } });

describe('in the game', () => {
  let sim: GameSim;
  afterEach(() => sim.dispose());
  const run = (seconds: number, beam = false): SimEvent[] => {
    const events: SimEvent[] = [];
    for (let t = 0; t < seconds; t += LOOP.stepSec) {
      sim.step({ move: STILL, beam });
      events.push(...sim.drainEvents());
    }
    return events;
  };
  const hover = ({ x, z }: Vec2): void => {
    Object.assign(sim.ship.pos, { x, z, y: sim.terrain.heightAt(x, z) + 13 });
    sim.ship.vel = { x: 0, z: 0 };
  };
  const load = (prop: PropId): void => {
    const { name, massKg, value } = PROPS[prop];
    sim.cargo.push({ name, massKg, value, prop, kind: 'prop' });
  };
  const drop = (): void => {
    sim.step({ move: STILL, beam: false, drop: true });
    sim.step({ move: STILL, beam: false, drop: false });
  };
  const person = (nth = 0): PersonEntity => sim.items.filter((i): i is PersonEntity => i.kind === 'person' && i.npc.mode === 'walking')[nth]!;
  const put = (p: PersonEntity, at: Vec2): void => p.body.setTranslation({ x: at.x, y: sim.terrain.heightAt(at.x, at.z) + 1, z: at.z }, true);
  const quietSpot = (): Vec2 => ({ x: sim.level.mothership.x + 16, z: sim.level.mothership.z });
  const tanks = (prop: PropId): PropEntity[] => sim.items.filter((i): i is PropEntity => i.kind === 'prop' && i.prop === prop);

  it('a dropped fuel tank explodes, burns for a while and lights up the ship', () => {
    sim = new GameSim(OPEN, 3);
    hover(quietSpot());
    run(0.1);
    const dark = sim.exposure;
    const before = tanks('fuelTank').length;
    load('fuelTank');
    drop();
    expect(run(3)).toContainEqual({ type: 'tank-burst', name: 'Fuel tank', spill: 'fire' });
    expect(tanks('fuelTank').length).toBe(before);
    expect(sim.town.puddles.map((p) => p.kind)).toEqual(['fire']);
    expect(sim.exposure).toBeGreaterThan(dark + 0.2);
    run(SPILLS.fire.puddle.lifeSec);
    expect(sim.town.puddles).toEqual([]);
    expect(sim.exposure).toBeLessThan(dark + 0.1);
  });

  it.each([['fuelTank', true], ['crate', false]] as const)('a single %s wrecks a barn: %s', (prop, wrecked) => {
    sim = new GameSim(COUNTRYSIDE_LEVEL, 2);
    const barn = sim.town.structures.find((s) => s.item.kind === 'barn')!;
    hover(barn.pos);
    load(prop);
    drop();
    run(18);
    expect(barn.wrecked).toBe(wrecked);
  });

  it('a tank survives being set down gently, and being caught in midair', () => {
    sim = new GameSim(OPEN, 3);
    const tank = tanks('fuelTank')[0]!;
    hover(tank.pos);
    run(0.4, true);
    expect(tank.pos.y - sim.terrain.heightAt(tank.pos.x, tank.pos.z)).toBeGreaterThan(0.9);
    run(2);
    expect(sim.items).toContain(tank);
    // Dropped from up high, and caught again right before it hits the ground.
    load('septicTank');
    const count = tanks('septicTank').length;
    hover(quietSpot());
    drop();
    const falling = tanks('septicTank').at(-1)!;
    for (let i = 0; i < 90 && falling.fallSpeed < 9; i++) sim.step({ move: STILL, beam: false });
    expect(falling.fallSpeed).toBeGreaterThan(8);
    const caught = run(1, true);
    expect(caught.some((e) => e.type === 'tank-burst')).toBe(false);
    expect(tanks('septicTank').length).toBe(count + 1);
  });

  it('one explosion sets off the tanks next to it', () => {
    sim = new GameSim(OPEN, 3);
    const tank = tanks('fuelTank')[0]!;
    hover({ x: tank.pos.x + 3, z: tank.pos.z });
    load('fuelTank');
    drop();
    expect(run(3).filter((e) => e.type === 'tank-burst').length).toBeGreaterThanOrEqual(2);
  });

  it('sewage keeps people gagging, makes them worth less, and scares them off in the end', () => {
    sim = new GameSim({ ...OPEN, camps: [], road: null }, 3);
    const p = person();
    const value = p.value;
    // Far from the ship, so that nothing else frightens them.
    const spot = { x: sim.level.mothership.x + 16, z: sim.level.mothership.z };
    hover(spot);
    load('septicTank');
    drop();
    put(p, { x: spot.x + 3, z: spot.z });
    run(2);
    expect(p.slimed).toBe(true);
    expect(p.name).toMatch(/^Smelly /);
    expect(p.value).toBe(Math.ceil(value * SPILLS.slime.valueShare));
    expect(p.npc.sickSec).toBeGreaterThan(0);
    hover({ x: spot.x + 80, z: spot.z });
    const from = { ...p.pos };
    run(2);
    expect(dist2d(p.pos, from)).toBeLessThan(0.5);
    run(SPILLS.slime.puddle.lifeSec + SPILLS.slime.sickSec);
    expect(p.npc.sickSec).toBe(0);
    expect(p.npc.nerves).toBeGreaterThan(0);
  });

  it('sewage on the windshield blinds a patrol car', () => {
    sim = new GameSim({ ...OPEN, camps: [], road: null }, 3);
    const spot = { x: sim.level.mothership.x + 16, z: sim.level.mothership.z };
    const car = createVehicle(900, sim.world, sim.terrain, { x: spot.x + 4, z: spot.z }, 0, 'patrolCar');
    Object.assign(car, { mode: 'chasing', sighting: 1, aboard: [{ id: 1, shirt: 0, reloadSec: 1 }, { id: 2, shirt: 0, reloadSec: 1 }] });
    sim.pursuit.pursuers.push(car);
    hover(spot);
    load('septicTank');
    drop();
    run(2.2);
    expect(car.blindSec).toBeGreaterThan(0);
    expect(car.sees).toBe(false);
  });

  it('a barn gives up its secret only once it is wrecked, and the find counts once it is home', () => {
    sim = new GameSim(valley({ artifactChance: 1 }), 2);
    const { secrets } = sim.layout;
    expect(secrets.length).toBe(1);
    const { scenery, prop } = secrets[0]!;
    const barn = sim.town.structures.find((s) => s.item === scenery)!;
    expect(tanks(prop)).toEqual([]);
    hover(barn.pos);
    load('fuelTank');
    drop();
    const events = run(20);
    expect(barn.wrecked).toBe(true);
    expect(events).toContainEqual({ type: 'found', name: PROPS[prop].name });
    const [artifact] = tanks(prop);
    const height = artifact!.pos.y - sim.terrain.heightAt(artifact!.pos.x, artifact!.pos.z);
    expect(height).toBeLessThan(1.5); // on the ground, not stuck on the ruin
    expect(dist2d(artifact!.pos, barn.pos)).toBeLessThan(25);
    hover(artifact!.pos);
    sim.ship.hull = sim.ship.stats.hull;
    run(6, true);
    expect(sim.cargo.some((c) => c.prop === prop)).toBe(true);
    expect(sim.finds).toEqual([]);
    hover(sim.level.mothership);
    run(1);
    expect(sim.finds).toEqual([prop]);
  });

  it('a meteorite glows until it is aboard', () => {
    sim = new GameSim(valley({ meteoriteChance: 1 }), 2);
    const rock = tanks('meteorite')[0]!;
    hover({ x: rock.pos.x, z: rock.pos.z });
    const lit = sim.exposure;
    run(14, true);
    expect(sim.cargo.map((c) => c.prop)).toContain('meteorite');
    expect(sim.exposure).toBeLessThan(lit);
  });

  it('extras change what the ship can do', () => {
    const stats = shipStats(newProgress(1).upgrades, EXTRA_IDS);
    sim = new GameSim(OPEN, 3, stats);
    const plain = new GameSim(OPEN, 3);
    expect(sim.exposure).toBeLessThan(plain.exposure);
    // Just out of reach of the normal beam.
    for (const s of [plain, sim]) {
      const crate = s.items.find((i) => i.kind === 'prop' && i.prop === 'crate' && s.items.every((o) => o === i || dist2d(o.pos, i.pos) > 9))!;
      Object.assign(s.ship.pos, { x: crate.pos.x + 3.9, z: crate.pos.z });
      s.step({ move: STILL, beam: true });
    }
    expect(plain.beam.target).toBeNull();
    expect(sim.beam.target).not.toBeNull();
    plain.dispose();
    hover({ x: 100, z: 100 });
    sim.ship.hull = 50;
    run(10);
    expect(sim.ship.hull).toBeGreaterThan(55);
  });
});

describe('where special things are', () => {
  const seeds = Array.from({ length: 12 }, (_, i) => i + 1);
  it('depends on the night and the land', () => {
    for (const seed of seeds) {
      const desert = generateLevel(nightLevel(PROTOTYPE_LEVEL, 1), seed);
      expect([desert.craters.length, desert.secrets.length]).toEqual([0, 0]);
      expect(desert.props.filter((p) => p.prop === 'fuelTank').length).toBeGreaterThan(0);
      const farm = generateLevel(valley({ meteoriteChance: 1, artifactChance: 1 }), seed);
      expect(farm.craters.length).toBe(1);
      expect(farm.secrets.map((s) => s.scenery.kind)).toEqual(['barn']);
      expect(farm.props.filter((p) => p.prop === 'fuelTank').length).toBeGreaterThan(0);
      expect(farm.props.filter((p) => p.prop === 'septicTank').length).toBeGreaterThan(0);
    }
  });
  it('never repeats what was found, and leaves the rest of the map alone', () => {
    for (const seed of seeds) {
      const level = valley({ meteoriteChance: 1, artifactChance: 1 });
      const all = generateLevel(level, seed, FIND_IDS);
      expect([all.craters.length, all.secrets.length]).toEqual([0, 0]);
      const first = generateLevel(level, seed);
      expect(first.scenery).toEqual(all.scenery);
      expect(first.people.slice(0, all.people.length)).toEqual(all.people);
      const [a, b] = ARTIFACTS;
      expect(generateLevel(level, seed, [a!, b!]).secrets.map((s) => s.prop)).toEqual([ARTIFACTS[2]]);
    }
  });
});

describe('finds and extras', () => {
  it('stay in the hold when crates are dropped', () => {
    const item = (prop: PropId) => ({ name: prop, kind: 'prop' as const, massKg: 1, value: 1, prop });
    expect(nextCrate([item('crate'), item('cube')])).toBe(0);
    expect(nextCrate([item('meteorite')])).toBe(-1);
  });
  it('can only be built from the right find, once, and for credits', () => {
    for (const id of EXTRA_IDS) {
      const { find, price } = EXTRAS[id];
      const rich = { ...newProgress(1), credits: price };
      expect(buyExtra(rich, id)).toBeNull();
      const found = afterNight(rich, earnings(0, 100, false), false, [find, find]);
      expect(found.finds).toEqual([find]);
      expect(buyExtra({ ...found, credits: price - 1 }, id)).toBeNull();
      const built = buyExtra(found, id)!;
      expect(built).toMatchObject({ credits: 0, extras: [id] });
      expect(buyExtra({ ...built, credits: 9999 }, id)).toBeNull();
    }
    expect(new Set(EXTRA_IDS.map((id) => EXTRAS[id].find)).size).toBe(FIND_IDS.length);
  });
  it('are saved, and older saves without them still load', () => {
    const data = new Map<string, string>();
    const store: Store = { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) };
    const p = { ...newProgress(4), finds: ['meteorite' as const, 'orb' as const], extras: ['jammer' as const] };
    saveGame(store, p);
    expect(loadGame(store)).toEqual(p);
    expect(parseSave(JSON.stringify({ version: 1, credits: 50, night: 7 }))).toMatchObject({ credits: 50, night: 7, finds: [], extras: [] });
    expect(parseSave(JSON.stringify({ version: 1, finds: ['gone', 'cube'], extras: 'x' }))).toMatchObject({ finds: ['cube'], extras: [] });
  });
});
