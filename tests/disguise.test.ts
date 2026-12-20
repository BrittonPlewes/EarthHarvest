import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { DISGUISE, DISGUISES, type DisguiseId } from '../src/config/disguises';
import { COUNTRYSIDE_LEVEL, PROTOTYPE_LEVEL, type LevelConfig } from '../src/config/level';
import { LOOP } from '../src/config/loop';
import type { SimEvent } from '../src/core/events';
import { parseSave } from '../src/core/save';
import type { Vec2 } from '../src/core/math';
import { GameSim } from '../src/core/sim';
import { createPerson } from '../src/entities/person';
import type { PersonEntity } from '../src/entities/liftable';
import { createRng } from '../src/core/rng';
import { initPhysics } from '../src/physics/physics';
import { chooseDisguise, newProgress, nightLevel } from '../src/systems/progression';
import { reportCall } from '../src/systems/pursuit';
import { generateLevel } from '../src/world/generateLevel';

beforeAll(initPhysics);

const STILL = { x: 0, z: 0 };
const RIGHT = { x: 1, z: 0 };
const OPEN: LevelConfig = { ...PROTOTYPE_LEVEL, mesas: [], scenery: {} };

describe('a disguise', () => {
  let sim: GameSim;
  afterEach(() => sim.dispose());

  const run = (seconds: number, input: { move?: Vec2; beam?: boolean } = {}): SimEvent[] => {
    const events: SimEvent[] = [];
    for (let t = 0; t < seconds; t += LOOP.stepSec) {
      sim.step({ move: STILL, beam: false, ...input });
      events.push(...sim.drainEvents());
    }
    return events;
  };
  const press = (): SimEvent[] => {
    sim.step({ move: STILL, beam: false, disguise: true });
    sim.step({ move: STILL, beam: false, disguise: false });
    return sim.drainEvents();
  };
  /** Nobody around, away from the mothership, in broad daylight. */
  const setUp = (id: DisguiseId | null): void => {
    sim = new GameSim(OPEN, 1, undefined, [], id);
    for (const i of sim.items) sim.world.removeRigidBody(i.body);
    sim.items.length = 0;
    Object.assign(sim.ship.pos, { x: 30, z: 0, y: sim.terrain.heightAt(30, 0) + 13 });
    sim.elapsedSec = OPEN.durationSec * 0.8;
  };
  const add = (archetype: string, away: number): PersonEntity => {
    const at = { x: sim.ship.pos.x + away, z: sim.ship.pos.z };
    const p = createPerson(sim.world, 5000 + sim.items.length, archetype, { ...at, y: sim.terrain.heightAt(at.x, at.z) }, createRng(1));
    sim.items.push(p);
    return p;
  };
  const why = (events: readonly SimEvent[]): string[] => events.flatMap((e) => (e.type === 'disguise-off' || e.type === 'disguise-refused' ? [e.why] : []));

  it('does nothing for those who have none', () => {
    setUp(null);
    expect(press()).toEqual([]);
    expect(sim.disguisedAs).toBeNull();
  });

  it('keeps people calm who would panic otherwise', () => {
    setUp('cloud');
    const p = add('camper', 8);
    press();
    expect(sim.disguisedAs?.name).toBe('Cloud');
    run(10);
    expect(p.npc.awareness).toBe(0);
    press();
    expect(sim.disguisedAs).toBeNull();
    run(6);
    expect(p.npc.awareness).toBeGreaterThan(0.4);
  });

  it('makes police lose the ship, but not while they are watching', () => {
    setUp('cloud');
    reportCall(sim.pursuit, sim.ship.pos);
    for (let i = 0; i < 60 && !sim.pursuit.pursuers.some((p) => p.mode === 'chasing'); i++) run(1);
    const car = sim.pursuit.pursuers.find((p) => p.mode === 'chasing')!;
    expect(car.sees).toBe(true);
    expect(why(press())).toEqual(['watched']);
    car.blindSec = 1;
    run(0.1);
    press();
    expect(sim.disguisedAs).not.toBeNull();
    sim.pursuit.bullets.length = 0;
    const events = run(8);
    expect(events.some((e) => e.type === 'shot-fired' || e.type === 'ship-hit')).toBe(false);
    expect(events).toContainEqual({ type: 'lost-them' });
  });

  it('is broken by the beam, by moving, and by running out', () => {
    setUp('cloud');
    press();
    expect(why(run(0.1, { beam: true }))).toEqual(['beam']);
    expect(why(press())).toEqual(['charging']);
    run(DISGUISE.cooldownSec);
    press();
    expect(why(run(1, { move: RIGHT }))).toEqual(['moved']);
    run(DISGUISE.cooldownSec + 2);
    press();
    expect(why(run(DISGUISE.wearSec + 1))).toEqual(['empty']);
  });

  it('can only be put on at a low speed', () => {
    setUp('cloud');
    run(1, { move: RIGHT });
    expect(why(press())).toEqual(['moving']);
  });

  it('a blimp can drift along', () => {
    setUp('blimp');
    press();
    const from = sim.ship.pos.x;
    expect(why(run(5, { move: RIGHT }))).toEqual([]);
    expect(sim.disguisedAs?.name).toBe('Blimp');
    expect(sim.ship.pos.x - from).toBeGreaterThan(15);
    expect(Math.hypot(sim.ship.vel.x, sim.ship.vel.z)).toBeLessThanOrEqual(DISGUISES.blimp.maxSpeed + 0.01);
  });

  it('attracts UFO hunters, who see through it once they are close', () => {
    setUp('cloud');
    add('ufoHunter', DISGUISES.cloud.notice - 4);
    press();
    expect(run(2).filter((e) => e.type === 'disguise-off')).toEqual([]);
    expect(run(12)).toContainEqual({ type: 'disguise-off', name: 'Cloud', why: 'skeptic', by: 'UFO hunter' });
  });

  it('brings people out of hiding', () => {
    setUp('cloud');
    const p = add('camper', 10);
    const tent = sim.shelters.find((s) => s.kind === 'tent')!;
    Object.assign(p.npc, { mode: 'hidden', shelter: tent, awareness: 0.7, callingSec: null });
    p.body.setEnabled(false);
    tent.occupants++;
    run(3);
    expect(p.npc.mode).toBe('hidden'); // the ship is right above them
    press();
    run(4);
    expect(p.npc.mode).toBe('walking');
  });

  it('UFO hunters film the ship and send the tape to the police', () => {
    setUp('cloud');
    add('ufoHunter', 14);
    const events = run(16);
    expect(events).toContainEqual({ type: 'filmed', name: 'UFO hunter' });
    expect(sim.pursuit.heat).toBeGreaterThan(0);
  });
});

describe('between nights', () => {
  it('disguises can be bought once, and switched for free', () => {
    const poor = newProgress(1);
    expect(chooseDisguise(poor, 'cloud')).toBeNull();
    const rich = { ...poor, credits: 1000 };
    const one = chooseDisguise(rich, 'cloud')!;
    const two = chooseDisguise(one, 'blimp')!;
    expect(two).toMatchObject({ disguise: 'blimp', disguises: ['cloud', 'blimp'], credits: 1000 - DISGUISES.cloud.price - DISGUISES.blimp.price });
    expect(chooseDisguise(two, 'blimp')).toBeNull();
    expect(chooseDisguise(two, 'cloud')).toMatchObject({ disguise: 'cloud', credits: two.credits });
  });

  it('old and damaged saves load without a disguise they do not own', () => {
    const save = (more: object): string => JSON.stringify({ version: 1, seed: 1, night: 3, ...more });
    expect(parseSave(save({}))).toMatchObject({ disguise: null, disguises: [] });
    expect(parseSave(save({ disguises: ['cloud', 'ghost'], disguise: 'blimp' }))).toMatchObject({ disguise: 'cloud', disguises: ['cloud'] });
  });

  it('UFO hunters show up in pairs on later nights, and leave the rest of the map alone', () => {
    const hunters = (level: LevelConfig, night: number): number => generateLevel(nightLevel(level, night), 5).people.filter((p) => p.archetype === 'ufoHunter').length;
    expect([1, 3, 4, 5].map((n) => hunters(PROTOTYPE_LEVEL, n))).toEqual([0, 0, 2, 2]);
    expect([7, 10].map((n) => hunters(COUNTRYSIDE_LEVEL, n))).toEqual([4, 6]);
    const [before, after] = [3, 4].map((n) => generateLevel(nightLevel(PROTOTYPE_LEVEL, n), 5));
    expect(after!.scenery).toEqual(before!.scenery);
    expect(after!.people.slice(0, before!.people.length)).toEqual(before!.people);
  });
});
