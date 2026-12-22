import { isAboard, LANDS, type LevelConfig } from '../config/level';
import { DISGUISES, type DisguiseId } from '../config/disguises';
import { milesAfter } from '../config/journey';
import type { FindId } from '../config/finds';
import { BASE_STATS, CREDITS, EXTRAS, type ExtraId, NIGHTS, UPGRADE_IDS, UPGRADES, type ShipStats, type UpgradeId } from '../config/progression';

/** Everything that carries over from one night to the next. */
export interface Progress {
  credits: number;
  /** The night to play next, starting at 1. */
  night: number;
  upgrades: Record<UpgradeId, number>;
  /** Rare things brought home, and the extras built from them. */
  finds: FindId[];
  extras: ExtraId[];
  /** The disguises that were bought, and the one in use. */
  disguises: DisguiseId[];
  disguise: DisguiseId | null;
  /** Maps of this playthrough are grown from this number. */
  seed: number;
}

export const newProgress = (seed: number): Progress => ({
  credits: 0,
  night: 1,
  upgrades: { speed: 0, capacity: 0, beamStrength: 0, beamSteadiness: 0, hull: 0, beamGrip: 0 },
  finds: [],
  extras: [],
  disguises: [],
  disguise: null,
  seed,
});

/** For trying out a later night: one upgrade of each kind for every two nights or so. */
export const trialProgress = (night: number, seed: number): Progress => {
  const start = newProgress(seed);
  const level = (id: UpgradeId): number => Math.min(UPGRADES[id].prices.length, Math.round((night - 1) * 0.4));
  const disguises: DisguiseId[] = night >= 5 ? ['cloud', 'blimp'] : ['cloud'];
  return { ...start, night, disguises, disguise: 'cloud', upgrades: Object.fromEntries(UPGRADE_IDS.map((id) => [id, level(id)])) as Progress['upgrades'] };
};

/** A stat with an upgrade at the given level. */
export const statAt = (id: UpgradeId, level: number): number => {
  const u = UPGRADES[id];
  return BASE_STATS[u.stat] + u.perLevel * level;
};

export function shipStats(upgrades: Progress['upgrades'], extras: readonly ExtraId[] = []): ShipStats {
  const stats: ShipStats = { ...BASE_STATS };
  for (const id of UPGRADE_IDS) stats[UPGRADES[id].stat] = statAt(id, upgrades[id]);
  for (const id of extras) stats[EXTRAS[id].stat] = EXTRAS[id].value;
  return stats;
}

/** Cost of the next level, or null if it is maxed out. */
export const nextPrice = (p: Progress, id: UpgradeId): number | null => UPGRADES[id].prices[p.upgrades[id]] ?? null;

/** Returns the progress after buying, or null if that isn't possible. */
export function buy(p: Progress, id: UpgradeId): Progress | null {
  const price = nextPrice(p, id);
  if (price === null || price > p.credits) return null;
  return { ...p, credits: p.credits - price, upgrades: { ...p.upgrades, [id]: p.upgrades[id] + 1 } };
}

/** Builds an extra, or returns null if it is missing the find or the credits. */
export function buyExtra(p: Progress, id: ExtraId): Progress | null {
  const { find, price } = EXTRAS[id];
  if (!p.finds.includes(find) || p.extras.includes(id) || price > p.credits) return null;
  return { ...p, credits: p.credits - price, extras: [...p.extras, id] };
}

/** Buys a disguise, or switches to one that was bought before. Returns null if that isn't possible. */
export function chooseDisguise(p: Progress, id: DisguiseId): Progress | null {
  if (p.disguise === id) return null;
  if (p.disguises.includes(id)) return { ...p, disguise: id };
  const { price } = DISGUISES[id];
  return price > p.credits ? null : { ...p, credits: p.credits - price, disguises: [...p.disguises, id], disguise: id };
}

export interface Earnings {
  delivered: number;
  bonus: number;
  /** Special requests, and leaving in time. Only paid for a night that was won. */
  extra: number;
  total: number;
}

export function earnings(points: number, quota: number, won: boolean, extra = 0): Earnings {
  if (!won) {
    const total = Math.round(points * CREDITS.perPoint * CREDITS.failedShare);
    return { delivered: total, bonus: 0, extra: 0, total };
  }
  const delivered = Math.round(points * CREDITS.perPoint);
  const bonus = Math.round(Math.max(0, points - quota) * CREDITS.bonusPerPoint);
  return { delivered, bonus, extra, total: delivered + bonus + extra };
}

/** Pays out a finished night. A won night moves on to the next; a lost one is played again. Finds that made it home are kept either way. */
export const afterNight = (p: Progress, earned: Earnings, won: boolean, finds: readonly FindId[] = []): Progress => ({
  ...p,
  finds: [...new Set([...p.finds, ...finds])],
  credits: p.credits + earned.total,
  night: won ? p.night + 1 : p.night,
});

/** The land a night is played in, whether it is the first night there, and the name of the place. */
export function landFor(night: number): { level: LevelConfig; isNew: boolean; place: string } {
  const { level, fromNight, places, returns } = [...LANDS].reverse().find((l) => night >= l.fromNight) ?? LANDS[0]!;
  return { level, isNew: night > 1 && night === fromNight && !returns, place: places[(night - fromNight) % places.length]! };
}

/** The place where the road leads by the given night. Nights on board the mothership aren't on any map. */
export function roadPlaceFor(night: number): string {
  let n = night;
  while (isAboard(landFor(n).level)) n++;
  return landFor(n).place;
}

/** The level for a given night: a higher quota, and police that respond sooner and in greater numbers. */
export function nightLevel(base: LevelConfig, night: number): LevelConfig {
  if (isAboard(base)) return { ...base, name: `Night ${night}` };
  const n = night - 1;
  const factor = Math.max(NIGHTS.minHeatFactor, NIGHTS.heatFactor ** n);
  const { fromNight, chance } = NIGHTS.meteorites;
  const { pursuer, nights } = base.reinforcements;
  const extra = nights.filter((from) => night >= from);
  return {
    ...base,
    name: `Night ${night}`,
    journey: { place: landFor(night).place, next: roadPlaceFor(night + 1), recalled: isAboard(landFor(night + 1).level), remnant: night > LANDS.find((l) => l.level.tribute)!.fromNight, miles: milesAfter(night), requests: NIGHTS.requests.filter((from) => night >= from).length },
    specials: {
      ...base.specials,
      ...(night >= fromNight && { meteoriteChance: chance }),
      seekers: { ...base.specials.seekers, groups: NIGHTS.seekers.filter((from) => night >= from).length },
    },
    quota: Math.min(NIGHTS.maxQuota, base.quota + NIGHTS.quotaPerNight * n),
    response: [
      ...base.response,
      ...extra.map(() => ({ heat: NIGHTS.extraHeat, pursuer, count: 1 })),
    ].map((tier) => ({ ...tier, heat: tier.heat * factor })),
  };
}

/** Retrying a night gives the same map again. */
export const nightSeed = (p: Progress): number => p.seed + p.night - 1;
