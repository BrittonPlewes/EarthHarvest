import { describe, expect, it } from 'vitest';
import { RODEO_LEVEL } from '../src/config/level';
import { dist2d } from '../src/core/math';
import { nightLevel } from '../src/systems/progression';
import { generateLevel } from '../src/world/generateLevel';
import { hideMothership } from '../src/world/journey';
import { Terrain } from '../src/world/terrain';

describe('the rodeo', () => {
  it.each([1, 2, 3, 4, 5, 6, 7, 8])('has fans in the stands on a bank, riders in the ring and trucks by the gate (seed %i)', (seed) => {
    const level = hideMothership(nightLevel(RODEO_LEVEL, 6), seed);
    const layout = generateLevel(level, seed);
    const rodeo = layout.rodeo!;
    expect(rodeo).not.toBeNull();
    const terrain = new Terrain(level.halfSize, seed, layout.flats, layout.mesas, layout.rim, layout.road, level.land);
    const floor = terrain.heightAt(rodeo.x, rodeo.z);
    const fans = layout.people.filter((p) => p.archetype === 'rodeoFan' && dist2d(p, rodeo) > rodeo.bank.inner);
    expect(fans.length).toBeGreaterThan(30);
    // They stand up on the bank, above the ring.
    for (const f of fans.filter((f) => dist2d(f, rodeo) < rodeo.bank.top)) expect(terrain.heightAt(f.x, f.z)).toBeGreaterThan(floor + 0.15);
    const ring = layout.people.filter((p) => dist2d(p, rodeo) < rodeo.arena);
    expect(ring.filter((p) => p.archetype === 'horseRider').length).toBeGreaterThanOrEqual(3);
    expect(ring.filter((p) => p.archetype === 'bullRider').length).toBeGreaterThanOrEqual(2);
    expect(layout.vehicles.filter((v) => v.def === 'farmTruck' && dist2d(v, rodeo) < rodeo.bank.outer + 15).length).toBe(4);
    expect(layout.scenery.filter((s) => s.kind === 'floodlight')).toHaveLength(4);
    for (const s of layout.scenery) expect(Math.max(Math.abs(s.x), Math.abs(s.z))).toBeLessThanOrEqual(level.halfSize);
    for (const s of layout.scenery.filter((s) => s.kind === 'oak' || s.kind === 'pine')) expect(dist2d(s, rodeo)).toBeGreaterThan(rodeo.bank.outer);
  });
});
