import { describe, expect, it } from 'vitest';
import { FESTIVAL_LEVEL } from '../src/config/level';
import { dist2d } from '../src/core/math';
import { nightLevel } from '../src/systems/progression';
import { generateLevel } from '../src/world/generateLevel';
import { hideMothership } from '../src/world/journey';

describe('the festival', () => {
  it.each([1, 2, 3, 4, 5, 6, 7, 8])('has a ring of camps around a stage and an effigy, all on the map, on a playa with no rock on it (seed %i)', (seed) => {
    const level = hideMothership(nightLevel(FESTIVAL_LEVEL, 4), seed);
    const layout = generateLevel(level, seed);
    const stage = layout.scenery.find((s) => s.kind === 'stage');
    expect(stage).toBeDefined();
    expect(layout.scenery.filter((s) => s.kind === 'effigy')).toHaveLength(1);
    const ring = layout.scenery.filter((s) => ['tent', 'tepee', 'trailer', 'flowerVan', 'camperVan'].includes(s.kind) && dist2d(s, stage!) < 30);
    expect(ring.length).toBe(FESTIVAL_LEVEL.festival!.ring > 0 ? FESTIVAL_LEVEL.festival!.camps : 0);
    for (const s of layout.scenery) expect(Math.max(Math.abs(s.x), Math.abs(s.z))).toBeLessThanOrEqual(level.halfSize);
    const playa = layout.playa!;
    for (const m of layout.mesas) expect(dist2d(m, playa)).toBeGreaterThan(playa.radius);
    for (const s of layout.scenery.filter((s) => s.kind === 'cactus' || s.kind === 'rock')) expect(dist2d(s, playa)).toBeGreaterThan(playa.radius);
    // Nearly everyone is at the festival, and they are all hippies of some kind.
    const there = layout.people.filter((p) => dist2d(p, stage!) < 30);
    expect(there.length).toBeGreaterThan(25);
    expect(new Set(there.map((p) => p.archetype))).toEqual(new Set(['reveler', 'hippie']));
    expect(dist2d(stage!, level.mothership)).toBeGreaterThan(level.clearRadius);
  });
});
