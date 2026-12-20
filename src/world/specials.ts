import { ARTIFACTS, CRATER_RADIUS, type FindId } from '../config/finds';
import type { LevelConfig } from '../config/level';
import type { SceneryKind } from '../config/props';
import type { Vec2 } from '../core/math';
import type { Rng } from '../core/rng';
import type { LevelLayout } from './generateLevel';

interface SpecialsSite {
  layout: LevelLayout;
  rng: Rng;
  claim: (p: Vec2, r: number) => void;
  findSpot: (r: number, near?: Vec2 & { within: number }) => Vec2 | null;
}

const METEORITE_ROOM = 6;
/** Where people hide what they found. */
const HIDEOUTS: readonly SceneryKind[] = ['barn', 'warehouse'];

/**
 * Tanks beside the buildings they belong to, and things to discover. Comes last, so the rest
 * of a map doesn't depend on what was already found.
 */
export function placeSpecials({ layout, rng, claim, findSpot }: SpecialsSite, { tanks, meteoriteChance, onlookers, artifactChance, seekers }: LevelConfig['specials'], found: readonly FindId[]): void {
  for (const { prop, near, within, chance } of tanks) {
    for (const s of layout.scenery.filter((i) => i.kind === near)) {
      if (rng.next() >= chance) continue;
      const p = findSpot(1.5, { x: s.x, z: s.z, within });
      if (!p) continue;
      layout.props.push({ ...p, prop, yaw: rng.range(0, Math.PI) });
      claim(p, 1.5);
    }
  }
  // The same rolls every time, whatever they are used for.
  const [meteorRoll, where, artifactRoll, which, whose] = [rng.next(), rng.next(), rng.next(), rng.next(), rng.next()];
  if (meteorRoll < meteoriteChance && !found.includes('meteorite')) {
    const p = layout.fields[Math.floor(where * layout.fields.length)] ?? findSpot(METEORITE_ROOM);
    if (p) {
      layout.craters.push({ x: p.x, z: p.z });
      layout.props.push({ x: p.x, z: p.z, prop: 'meteorite', yaw: where * Math.PI });
      onlookers.forEach((archetype, i) => {
        const a = (where + i / onlookers.length) * Math.PI * 2;
        layout.people.push({ x: p.x + Math.sin(a) * CRATER_RADIUS, z: p.z + Math.cos(a) * CRATER_RADIUS, archetype, pen: { x: p.x, z: p.z, roam: CRATER_RADIUS + 2 } });
      });
    }
  }
  const missing = ARTIFACTS.filter((a) => !found.includes(a));
  const barns = layout.scenery.filter((i) => HIDEOUTS.includes(i.kind));
  const artifact = missing[Math.floor(which * missing.length)];
  const barn = barns[Math.floor(whose * barns.length)];
  if (artifactRoll < artifactChance && artifact && barn) layout.secrets.push({ scenery: barn, prop: artifact });
  for (let i = 0; i < seekers.groups; i++) {
    const p = findSpot(2);
    if (!p) continue;
    claim(p, 2);
    for (let k = 0; k < seekers.together; k++) layout.people.push({ x: p.x + (k - (seekers.together - 1) / 2) * 1.4, z: p.z, archetype: seekers.archetype });
  }
}
