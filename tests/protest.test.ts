import { describe, expect, it } from 'vitest';
import { PROTEST_LEVEL } from '../src/config/level';
import { dist2d } from '../src/core/math';
import { nightLevel } from '../src/systems/progression';
import { generateLevel } from '../src/world/generateLevel';
import { hideMothership } from '../src/world/journey';
import { Terrain } from '../src/world/terrain';

describe('the protest', () => {
  it.each([1, 2, 3, 4, 5, 6, 7, 8])('has a stage in a park, a crowd, and a march along the street into it (seed %i)', (seed) => {
    const level = hideMothership(nightLevel(PROTEST_LEVEL, 10), seed);
    const layout = generateLevel(level, seed);
    const protest = layout.protest!;
    expect(protest).not.toBeNull();
    const { park, speaker } = protest;
    // Not the mothership's park.
    const m = level.mothership;
    expect(m.x > park.x0 && m.x < park.x1 && m.z > park.z0 && m.z < park.z1).toBe(false);
    expect(Math.max(Math.abs(park.x0), Math.abs(park.x1), Math.abs(park.z0), Math.abs(park.z1))).toBeLessThan(level.halfSize);
    // The speaker stands up on the stage.
    const terrain = new Terrain(level.halfSize, seed, layout.flats, layout.mesas, layout.rim, layout.road, level.land);
    expect(terrain.heightAt(speaker.x, speaker.z) - terrain.groundAt(speaker.x, speaker.z)).toBeGreaterThan(1);
    expect(layout.people.filter((p) => p.archetype === 'organizer')).toHaveLength(1);
    const crowd = layout.people.filter((p) => p.faces && !p.route && p.archetype !== 'organizer');
    expect(crowd.length).toBeGreaterThanOrEqual(40);
    for (const p of crowd) expect(p.x > park.x0 && p.x < park.x1 && p.z > park.z0 && p.z < park.z1).toBe(true);
    const march = layout.people.filter((p) => p.route?.once);
    expect(march.length).toBeGreaterThan(50);
    // They start on the street below the park, and end up in it.
    for (const p of march) {
      expect(p.z).toBeGreaterThan(park.z1);
      const last = p.route!.stops.at(-1)!;
      expect(last.x > park.x0 && last.x < park.x1 && last.z > park.z0 && last.z < park.z1).toBe(true);
    }
    // Nothing parked in their way.
    for (const v of layout.vehicles) for (const p of march) expect(dist2d(v, p)).toBeGreaterThan(1.5);
  });
});
