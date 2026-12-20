import { REQUESTS, type RequestDef } from '../config/requests';
import type { Rng } from '../core/rng';
import type { Structure } from '../entities/structure';

export interface Request {
  def: RequestDef;
  count: number;
  /** How many of them were brought home or wrecked so far. */
  have: number;
}

export const isDone = (r: Request): boolean => r.have >= r.count;

/** Picks things to ask for that this map has enough of, never two of the same. */
export function pickRequests(howMany: number, items: readonly { name: string }[], structures: readonly Structure[], rng: Rng): Request[] {
  const around = ({ want }: RequestDef): number =>
    'deliver' in want ? items.filter((i) => i.name === want.deliver).length : structures.filter((s) => s.item.kind === want.wreck).length;
  const left = REQUESTS.map((def) => ({ def, count: rng.int(...def.count), have: 0 })).filter(({ def, count }) => around(def) >= count + def.spare);
  const picked: Request[] = [];
  while (picked.length < howMany && left.length > 0) picked.push(left.splice(rng.int(0, left.length - 1), 1)[0]!);
  return picked;
}

/** Counts again. Returns the requests that were fulfilled just now. */
export function updateRequests(requests: readonly Request[], delivered: readonly { name: string }[], structures: readonly Structure[]): Request[] {
  return requests.filter((r) => {
    const { want } = r.def;
    const before = isDone(r);
    r.have = Math.min(r.count, 'deliver' in want ? delivered.filter((d) => d.name === want.deliver).length : structures.filter((s) => s.wrecked && s.item.kind === want.wreck).length);
    return !before && isDone(r);
  });
}
