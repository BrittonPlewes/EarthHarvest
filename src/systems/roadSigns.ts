import { milesAfter } from '../config/journey';
import { RACE, ROAD_SIGNS } from '../config/race';
import { createRng } from '../core/rng';
import type { RaceObstacle } from '../world/raceRoad';
import { isAboard } from '../config/level';
import { landFor, roadPlaceFor } from './progression';

export type RoadSign =
  /** Places ahead, nearest first. */
  | { style: 'towns'; towns: { name: string; miles: number }[] }
  /** A stop along the road. */
  | { style: 'service'; lines: readonly string[] }
  | { style: 'notice'; lines: readonly string[] };

/** What is on each road sign of the race to the given night, in the order in which they are passed. */
export function planSigns(obstacles: readonly RaceObstacle[], night: number, seed: number): RoadSign[] {
  const rng = createRng(seed ^ 0x3c6ef372);
  const spots = obstacles.filter((o) => o.kind === 'roadSign');
  // At most one, and not the first thing you see.
  const notice = spots.length > 2 && rng.next() < ROAD_SIGNS.noticeChance ? rng.int(1, spots.length - 1) : -1;
  const services = [...ROAD_SIGNS.services];
  let towns = true;
  return spots.map(({ s }, i): RoadSign => {
    if (i === notice) return { style: 'notice', lines: ROAD_SIGNS.notice };
    const asTowns = towns;
    towns = !towns;
    if (!asTowns && services.length > 0) return { style: 'service', lines: services.splice(rng.int(0, services.length - 1), 1)[0]! };
    let miles = Math.max(1, Math.round(milesAfter(Math.max(1, night - 1)) * (1 - s / RACE.length)));
    // Nights on board the mothership aren't stops along the road.
    const ahead3: number[] = [];
    for (let n = night; ahead3.length < 3; n++) if (!isAboard(landFor(n).level)) ahead3.push(n);
    return {
      style: 'towns',
      towns: ahead3.map((stop, ahead) => {
        if (ahead > 0) miles += milesAfter(stop - 1);
        return { name: roadPlaceFor(stop), miles };
      }),
    };
  });
}
