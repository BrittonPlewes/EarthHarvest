import { DISGUISE_IDS } from '../config/disguises';
import { FIND_IDS } from '../config/finds';
import { EXTRA_IDS, UPGRADE_IDS, UPGRADES } from '../config/progression';
import { newProgress, type Progress } from '../systems/progression';

const KEY = 'earth-harvest-save';
/** Where saves were kept while the game was called Ufo Harvest. Read if there is no newer save. */
const OLD_KEY = 'ufo-harvest-save';
/** Raise this when the format changes, and add a step to MIGRATIONS so old saves keep working. */
export const SAVE_VERSION = 1;

type Raw = Record<string, unknown>;
/** `MIGRATIONS[n]` turns a save of version n into version n + 1. */
const MIGRATIONS: Readonly<Record<number, (old: Raw) => Raw>> = {};

/** The part of localStorage that saving needs, so tests can use a stand-in. */
export type Store = Pick<Storage, 'getItem' | 'setItem'>;

const count = (v: unknown, fallback: number, max = Number.MAX_SAFE_INTEGER): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(0, Math.trunc(v))) : fallback;
const isObject = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v);

/** The browser's storage. Where that is blocked, even looking at it can fail, so this offers one that refuses everything. */
export function browserStore(): Store {
  try {
    return window.localStorage;
  } catch {
    return {
      getItem: () => null,
      setItem: () => {
        throw new Error('Storage is blocked');
      },
    };
  }
}

/** Reads a save of any known version. Returns null if it can't be understood. */
export function parseSave(text: string): Progress | null {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return null;
  }
  if (!isObject(raw)) return null;
  let data = raw;
  let version = count(raw['version'], 0);
  if (version < 1 || version > SAVE_VERSION) return null;
  for (; version < SAVE_VERSION; version++) {
    const migrate = MIGRATIONS[version];
    if (!migrate) return null;
    data = migrate(data);
  }
  const progress = newProgress(count(data['seed'], 1));
  progress.credits = count(data['credits'], 0);
  progress.night = Math.max(1, count(data['night'], 1));
  const upgrades = isObject(data['upgrades']) ? data['upgrades'] : {};
  for (const id of UPGRADE_IDS) progress.upgrades[id] = count(upgrades[id], 0, UPGRADES[id].prices.length);
  const known = <T extends string>(ids: readonly T[], list: unknown): T[] => (Array.isArray(list) ? ids.filter((id) => list.includes(id)) : []);
  progress.finds = known(FIND_IDS, data['finds']); // missing in saves from before there were any
  progress.extras = known(EXTRA_IDS, data['extras']);
  progress.disguises = known(DISGUISE_IDS, data['disguises']);
  progress.disguise = progress.disguises.find((id) => id === data['disguise']) ?? progress.disguises[0] ?? null;
  return progress;
}

/** Loads the saved game, if there is one. A save that can't be read is set aside, not thrown away. */
export function loadGame(store: Store): Progress | null {
  try {
    const text = store.getItem(KEY) ?? store.getItem(OLD_KEY);
    if (text === null) return null;
    const progress = parseSave(text);
    if (!progress) store.setItem(`${KEY}-unreadable`, text);
    return progress;
  } catch {
    return null; // storage is blocked, such as in some private windows
  }
}

/** Returns false if the browser refused to store it. */
export function saveGame(store: Store, progress: Progress): boolean {
  try {
    store.setItem(KEY, JSON.stringify({ version: SAVE_VERSION, ...progress }));
    return true;
  } catch {
    return false;
  }
}
