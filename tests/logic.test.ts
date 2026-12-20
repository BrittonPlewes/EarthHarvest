import { roadGap } from '../src/world/road';
import { describe, expect, it } from 'vitest';
import { AWARENESS } from '../src/config/awareness';
import { BEAM } from '../src/config/beam';
import { HEAT } from '../src/config/heat';
import { LOOP } from '../src/config/loop';
import { COUNTRYSIDE_LEVEL, PROTOTYPE_LEVEL } from '../src/config/level';
import { SHIP } from '../src/config/ship';
import { createFixedStepper } from '../src/core/loop';
import { createShip, stepShip } from '../src/entities/ship';
import { combineInputs, screenToWorld, createPress } from '../src/input/InputState';
import { liftSpeed, nextStability } from '../src/systems/beamMath';
import { LIGHTS } from '../src/config/lights';
import { brightness, clockLabel } from '../src/systems/dayClock';
import { exposureAt, type LightSource } from '../src/systems/exposure';
import { nextHeat, wantedCount } from '../src/systems/heat';
import { alarmCeiling, nextLevel } from '../src/systems/npc/awareness';
import { fitsAboard, loadFactors } from '../src/systems/payload';
import { generateLevel } from '../src/world/generateLevel';

describe('beam math', () => {
  it('lifts heavier things more slowly', () => {
    expect(liftSpeed(160)).toBeLessThan(liftSpeed(70));
  });
  it('loses stability only above the safe speed, and stays within 0..1', () => {
    expect(nextStability(0.5, BEAM.safeSpeed + 5, 0.1)).toBeLessThan(0.5);
    expect(nextStability(0.5, BEAM.safeSpeed, 0.1)).toBeGreaterThan(0.5);
    expect(nextStability(0.01, 100, 1)).toBe(0);
    expect(nextStability(0.99, 0, 10)).toBe(1);
  });
});

describe('payload', () => {
  it('reduces every flight stat as the hold fills', () => {
    const empty = loadFactors(0);
    const full = loadFactors(1);
    expect(empty).toEqual({ speed: 1, accel: 1, turn: 1 });
    for (const k of ['speed', 'accel', 'turn'] as const) {
      expect(full[k]).toBeLessThan(1);
      expect(full[k]).toBeGreaterThan(0);
    }
  });
  it('only accepts what fits', () => {
    const cargo = [{ name: 'x', kind: 'prop' as const, massKg: SHIP.capacityKg - 50, value: 0 }];
    expect(fitsAboard(cargo, 50)).toBe(true);
    expect(fitsAboard(cargo, 51)).toBe(false);
  });
});

describe('ship', () => {
  const fly = (load: number, seconds: number): number => {
    const ship = createShip({ x: 0, y: 0, z: 0 });
    for (let t = 0; t < seconds; t += LOOP.stepSec) stepShip(ship, { x: 1, z: 0 }, load, 1000, LOOP.stepSec);
    return ship.vel.x;
  };
  it('is slower to speed up and has a lower top speed when loaded', () => {
    expect(fly(1, 0.3)).toBeLessThan(fly(0, 0.3));
    expect(fly(0, 5)).toBeCloseTo(SHIP.maxSpeed);
    expect(fly(1, 5)).toBeCloseTo(SHIP.maxSpeed * (1 - SHIP.fullLoadPenalty.speed));
  });
  it('stays inside the level and can reverse', () => {
    const ship = createShip({ x: 0, y: 0, z: 0 });
    for (let i = 0; i < 600; i++) stepShip(ship, { x: 1, z: 0 }, 0, 10, LOOP.stepSec);
    expect(ship.pos.x).toBe(10);
    for (let i = 0; i < 30; i++) stepShip(ship, { x: -1, z: 0 }, 0, 10, LOOP.stepSec);
    expect(ship.pos.x).toBeLessThan(10);
  });
});

describe('input', () => {
  it('merges devices without exceeding full speed', () => {
    const right = { read: () => ({ move: { x: 1, z: 0 }, beam: false }) };
    const up = { read: () => ({ move: { x: 0, z: -1 }, beam: true }) };
    const i = combineInputs([right, up]);
    expect(Math.hypot(i.move.x, i.move.z)).toBeCloseTo(1);
    expect(i.beam).toBe(true);
  });
  it('moves away from the camera when the player presses up', () => {
    const w = screenToWorld({ x: 0, z: -1 }, Math.PI / 4);
    expect(w.x).toBeCloseTo(-Math.SQRT1_2);
    expect(w.z).toBeCloseTo(-Math.SQRT1_2);
  });
});

describe('fixed stepper', () => {
  it('steps at a fixed rate and limits catch-up', () => {
    let steps = 0;
    const advance = createFixedStepper(() => steps++);
    for (let i = 0; i < 30; i++) advance(1 / 30);
    expect(steps).toBeGreaterThanOrEqual(59);
    expect(steps).toBeLessThanOrEqual(60);
    steps = 0;
    advance(10);
    expect(steps).toBeLessThanOrEqual(Math.ceil(LOOP.maxFrameSec / LOOP.stepSec) + 1);
  });
});

describe('day clock', () => {
  it('runs from sunset to dawn', () => {
    expect(clockLabel(0)).toBe('7:30 PM');
    expect(clockLabel(0.45)).toBe('12:00 AM');
    expect(clockLabel(1)).toBe('5:30 AM');
  });
});

describe('awareness rules', () => {
  it('is darkest at midnight and brightest at dawn', () => {
    expect(brightness(0.45)).toBeLessThan(brightness(0));
    expect(brightness(1)).toBe(1);
    expect(brightness(0.75)).toBeGreaterThan(brightness(0.65));
  });
  it('rises through every stage, and panic subsides through them too', () => {
    expect(nextLevel('relaxed', 0.3)).toBe('curious');
    expect(nextLevel('curious', 0.5)).toBe('suspicious');
    expect(nextLevel('suspicious', 0.9)).toBe('alarmed');
    expect(nextLevel('alarmed', 1)).toBe('aware');
    expect(nextLevel('aware', 0.9)).toBe('aware');
    expect(nextLevel('aware', 0.6)).toBe('suspicious');
  });
  it('lets only nearby things cause panic', () => {
    expect(alarmCeiling(0.01)).toBeLessThan(AWARENESS.stages.suspicious);
    expect(alarmCeiling(0.6)).toBe(1);
  });
});

describe('light', () => {
  const lamp = (x: number, on = true): LightSource => ({ pos: { x, z: 0 }, def: LIGHTS.lampPost, isOn: () => on });
  const here = { x: 0, z: 0 };
  it('makes the ship easier to spot close to a lamp, and fades with distance', () => {
    const at = [0, 8, 16, 24, 30].map((x) => exposureAt(here, 0.1, [lamp(x)]));
    for (let i = 1; i < at.length; i++) expect(at[i]).toBeLessThan(at[i - 1]!);
    expect(at[0]).toBeGreaterThan(0.6);
    expect(at[4]).toBeCloseTo(0.1);
  });
  it('adds up from several lamps without passing full daylight, and ignores broken ones', () => {
    const two = exposureAt(here, 0.1, [lamp(5), lamp(-5)]);
    expect(two).toBeGreaterThan(exposureAt(here, 0.1, [lamp(5)]));
    expect(exposureAt(here, 0.9, Array.from({ length: 20 }, () => lamp(0)))).toBeLessThanOrEqual(1);
    expect(exposureAt(here, 0.1, [lamp(0, false)])).toBeCloseTo(0.1);
  });
});

describe('heat', () => {
  const tier = { heat: 0.5, pursuer: 'patrolCar', count: 2 };
  it('cools only while nobody sees the ship', () => {
    expect(nextHeat(0.5, true, 1)).toBe(0.5);
    expect(nextHeat(0.5, false, 1)).toBeLessThan(0.5);
    expect(nextHeat(0, false, 1)).toBe(0);
  });
  it('keeps pursuers out until heat is well below what summoned them', () => {
    expect(wantedCount(tier, 0.5, 0)).toBe(2);
    expect(wantedCount(tier, 0.45, 2)).toBe(2);
    expect(wantedCount(tier, 0.45, 0)).toBe(0);
    expect(wantedCount(tier, 0.5 - HEAT.standDownMargin - 0.01, 2)).toBe(0);
  });
});

describe('a press', () => {
  it('is seen once even if it ends before anyone looks', () => {
    const p = createPress();
    p.down();
    p.up();
    expect([p.read(), p.read()]).toEqual([true, false]);
    p.down();
    expect([p.read(), p.read()]).toEqual([true, true]);
    p.up();
    expect(p.read()).toBe(false);
  });
});

describe('level generation', () => {
  it('repeats for the same seed and differs for another', () => {
    expect(generateLevel(PROTOTYPE_LEVEL, 7)).toEqual(generateLevel(PROTOTYPE_LEVEL, 7));
    expect(generateLevel(PROTOTYPE_LEVEL, 7)).not.toEqual(generateLevel(PROTOTYPE_LEVEL, 8));
  });

  it('fills the countryside with a town, farms that a track leads to, and fields that keep clear', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const { road, scenery, people, lanes, fields, rim, mesas } = generateLevel(COUNTRYSIDE_LEVEL, seed);
      const all = (kind: string) => scenery.filter((s) => s.kind === kind);
      expect(all('church').length).toBe(1);
      expect(all('townhouse').length).toBe(6);
      const barns = all('barn');
      expect(barns.length).toBe(5);
      expect(all('silo').length).toBe(barns.length);
      expect(lanes.length).toBe(barns.length);
      for (const lane of lanes) {
        expect(roadGap(road, lane.at(-1)!)).toBeLessThan(0);
        expect(barns.some((b) => Math.hypot(b.x - lane[0]!.x, b.z - lane[0]!.z) < 12)).toBe(true);
      }
      expect(fields.length).toBeGreaterThanOrEqual(2);
      for (const f of fields) {
        for (const s of scenery) {
          const [dx, dz] = [s.x - f.x, s.z - f.z];
          const inside = Math.abs(dx * Math.cos(f.yaw) - dz * Math.sin(f.yaw)) < f.width / 2 && Math.abs(dx * Math.sin(f.yaw) + dz * Math.cos(f.yaw)) < f.length / 2;
          expect(inside).toBe(false);
        }
      }
      for (const s of scenery) expect(roadGap(road, s)).toBeGreaterThan(1);
      expect(people.filter((p) => p.archetype === 'farmer').length).toBeGreaterThanOrEqual(10);
      expect(people.filter((p) => p.archetype === 'armedFarmer').length).toBe(5);
      expect(people.filter((p) => ['cow', 'sheep', 'pig'].includes(p.archetype)).length).toBeGreaterThanOrEqual(25);
      expect(people.filter((p) => p.archetype === 'townsperson').length).toBeGreaterThanOrEqual(6);
      expect(rim.length + mesas.length).toBe(0);
    }
  });

  it('always has a clear road, a truck stop, hippies and truckers', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const { road, scenery, people, props, mesas, rim } = generateLevel(PROTOTYPE_LEVEL, seed);
      const count = (kind: string): number => scenery.filter((s) => s.kind === kind).length;
      expect(count('diner')).toBe(1);
      expect(count('truck')).toBeGreaterThanOrEqual(3);
      expect(count('flowerVan')).toBeGreaterThanOrEqual(2);
      expect(people.filter((p) => p.archetype === 'trucker').length).toBeGreaterThanOrEqual(3);
      expect(people.filter((p) => p.archetype === 'hippie').length).toBeGreaterThanOrEqual(6);
      for (const s of [...scenery, ...props]) expect(roadGap(road, s)).toBeGreaterThan(1);
      for (const m of [...mesas, ...rim]) expect(roadGap(road, m)).toBeGreaterThan(m.radius);
      expect(roadGap(road, PROTOTYPE_LEVEL.mothership)).toBeGreaterThan(PROTOTYPE_LEVEL.mothership.dockRadius);
    }
  });
});
