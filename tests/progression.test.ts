import { describe, expect, it } from 'vitest';
import { PROTOTYPE_LEVEL } from '../src/config/level';
import { BASE_STATS, UPGRADE_IDS, UPGRADES } from '../src/config/progression';
import { loadGame, parseSave, SAVE_VERSION, saveGame, type Store } from '../src/core/save';
import { GameSim } from '../src/core/sim';
import { initPhysics } from '../src/physics/physics';
import { liftSpeed, nextStability } from '../src/systems/beamMath';
import { afterNight, buy, earnings, newProgress, nextPrice, nightLevel, nightSeed, shipStats, landFor } from '../src/systems/progression';

describe('credits', () => {
  it('pay for what was delivered, with a bonus above the quota', () => {
    expect(earnings(100, 100, true)).toEqual({ delivered: 100, bonus: 0, extra: 0, total: 100 });
    expect(earnings(160, 100, true).total).toBe(190);
  });
  it('are much lower after a failed night, but never nothing to show for it', () => {
    expect(earnings(80, 100, false).total).toBe(20);
    expect(earnings(0, 100, false).total).toBe(0);
  });
  it('carry over, and only a won night moves on', () => {
    const p = { ...newProgress(5), credits: 10 };
    const won = afterNight(p, earnings(120, 100, true), true);
    expect(won).toMatchObject({ credits: 140, night: 2 });
    expect(nightSeed(won)).not.toBe(nightSeed(p));
    const lost = afterNight(p, earnings(40, 100, false), false);
    expect(lost).toMatchObject({ credits: 20, night: 1 });
    expect(nightSeed(lost)).toBe(nightSeed(p));
  });
});

describe('upgrades', () => {
  it('start from the stock ship', () => {
    expect(shipStats(newProgress(1).upgrades)).toEqual(BASE_STATS);
  });
  it.each(UPGRADE_IDS)('%s can be bought up to its highest level, each step better', (id) => {
    let p = { ...newProgress(1), credits: 100000 };
    const { stat, prices } = UPGRADES[id];
    for (const price of prices) {
      const after = buy(p, id)!;
      expect(after.credits).toBe(p.credits - price);
      expect(shipStats(after.upgrades)[stat]).toBeGreaterThan(shipStats(p.upgrades)[stat]);
      p = after;
    }
    expect(nextPrice(p, id)).toBeNull();
    expect(buy(p, id)).toBeNull();
  });
  it('need enough credits', () => {
    expect(buy({ ...newProgress(1), credits: UPGRADES.speed.prices[0] - 1 }, 'speed')).toBeNull();
  });
  it('make the beam lift faster and forgive more movement', () => {
    expect(liftSpeed(70, 2)).toBeCloseTo(liftSpeed(70) * 2);
    expect(nextStability(0.5, 7, 0.1, undefined, 2)).toBeGreaterThan(nextStability(0.5, 7, 0.1));
  });
  it('reach the ship', async () => {
    await initPhysics();
    const upgrades = { speed: 5, capacity: 5, beamStrength: 5, beamSteadiness: 5, hull: 5, beamGrip: 3 };
    const sim = new GameSim(PROTOTYPE_LEVEL, 1, shipStats(upgrades));
    sim.items.length = 0;
    expect(sim.ship.hull).toBe(200);
    for (let i = 0; i < 100; i++) sim.step({ move: { x: 0, z: -1 }, beam: false });
    expect(Math.hypot(sim.ship.vel.x, sim.ship.vel.z)).toBeGreaterThan(BASE_STATS.maxSpeed + 5);
    sim.cargo.push({ name: 'x', kind: 'prop', massKg: 400, value: 0 });
    expect(sim.load).toBeCloseTo(0.5);
    sim.dispose();
  });
});

describe('lands', () => {
  it('start in the desert, then move on to the countryside, then to the city, and then back on board', () => {
    // Three nights in each land, the last of them a special one.
    expect([1, 2, 3].map((n) => landFor(n).level.biome)).toEqual(['desert', 'desert', 'desert']);
    expect([1, 2, 3].map((n) => landFor(n).level.festival !== undefined)).toEqual([false, false, true]);
    expect([4, 5, 6].map((n) => landFor(n).level.biome)).toEqual(['rural', 'rural', 'rural']);
    expect([4, 5, 6].map((n) => landFor(n).level.rodeo !== undefined)).toEqual([false, false, true]);
    expect([7, 8, 9, 10, 11, 12, 40].map((n) => landFor(n).level.biome)).toEqual(['urban', 'urban', 'urban', 'orbit', 'orbit', 'urban', 'urban']);
    expect([7, 8, 9, 10, 11].map((n) => landFor(n).level.city?.protest !== undefined)).toEqual([false, false, true, false, false]);
    // Back to the city after the mothership isn't news.
    expect([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((n) => landFor(n).isNew)).toEqual([false, false, true, true, false, true, true, false, true, true, true, false]);
    expect([7, 8, 9, 10, 11, 12].map((n) => landFor(n).place)).toEqual(['Neon Heights', 'Downtown Glimmer', 'Civic Center', 'The mothership', 'The mothership', 'Midtown']);
  });
});

describe('nights', () => {
  it('get harder, without changing the first', () => {
    const { name: _, journey: __, ...first } = nightLevel(PROTOTYPE_LEVEL, 1);
    expect(PROTOTYPE_LEVEL).toMatchObject(first);
    for (let n = 2; n < 12; n++) {
      const before = nightLevel(PROTOTYPE_LEVEL, n - 1);
      const now = nightLevel(PROTOTYPE_LEVEL, n);
      expect(now.quota).toBeGreaterThanOrEqual(before.quota);
      expect(now.response.length).toBeGreaterThanOrEqual(before.response.length);
      expect(now.response[0]!.heat).toBeLessThanOrEqual(before.response[0]!.heat);
      expect(now.response[0]!.heat).toBeGreaterThan(0);
    }
    expect(nightLevel(PROTOTYPE_LEVEL, 7).response.length).toBe(4);
  });
});

describe('saves', () => {
  const store = (): Store & { data: Map<string, string> } => {
    const data = new Map<string, string>();
    return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) };
  };
  it('come back exactly as they were', () => {
    const s = store();
    expect(loadGame(s)).toBeNull();
    const p = { ...newProgress(42), credits: 77, night: 4 };
    p.upgrades.hull = 2;
    expect(saveGame(s, p)).toBe(true);
    expect(loadGame(s)).toEqual(p);
  });
  it('that are damaged are repaired where possible', () => {
    const text = JSON.stringify({ version: 1, credits: -5, night: 'x', upgrades: { speed: 99, hull: 2.7, gone: 3 } });
    const p = parseSave(text)!;
    expect(p).toMatchObject({ credits: 0, night: 1 });
    expect(p.upgrades).toEqual({ speed: 5, capacity: 0, beamStrength: 0, beamSteadiness: 0, hull: 2, beamGrip: 0 });
  });
  it('that cannot be read are kept aside, not overwritten', () => {
    for (const text of ['{oops', '[]', 'null', JSON.stringify({ version: SAVE_VERSION + 1, credits: 5 })]) {
      const s = store();
      s.data.set('earth-harvest-save', text);
      expect(loadGame(s)).toBeNull();
      expect(s.data.get('earth-harvest-save-unreadable')).toBe(text);
    }
  });
  it('made while the game was called Ufo Harvest still load', () => {
    const s = store();
    s.data.set('ufo-harvest-save', JSON.stringify({ version: SAVE_VERSION, ...newProgress(1), night: 4 }));
    expect(loadGame(s)?.night).toBe(4);
    expect(saveGame(s, { ...newProgress(1), night: 5 })).toBe(true);
    expect(loadGame(s)?.night).toBe(5);
  });
  it('never crash the game when the browser blocks storage', () => {
    const blocked: Store = {
      getItem: () => { throw new Error('blocked'); },
      setItem: () => { throw new Error('blocked'); },
    };
    expect(loadGame(blocked)).toBeNull();
    expect(saveGame(blocked, newProgress(1))).toBe(false);
  });
});
