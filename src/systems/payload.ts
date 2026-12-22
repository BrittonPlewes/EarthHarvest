import { propDef, type PropId } from '../config/props';
import { SHIP } from '../config/ship';
import { clamp01 } from '../core/math';

export interface CargoItem {
  name: string;
  kind: 'person' | 'animal' | 'prop';
  massKg: number;
  value: number;
  /** A person, or an animal with a person on its back. */
  earthling?: boolean;
  /** Set for the hive's guards, who can be thrown out again. */
  guard?: string;
  /** Set for crates, which can be dropped again. */
  prop?: PropId;
}

export const cargoMass = (cargo: readonly CargoItem[]): number => cargo.reduce((sum, c) => sum + c.massKg, 0);
export const fitsAboard = (cargo: readonly CargoItem[], massKg: number, capacityKg: number = SHIP.capacityKg): boolean =>
  cargoMass(cargo) + massKg <= capacityKg;

/** The crate or tank that would be dropped next: the one loaded last. Rare finds stay aboard. */
export const nextCrate = (cargo: readonly CargoItem[]): number => cargo.map((c) => c.prop !== undefined && !propDef(c.prop).find).lastIndexOf(true);

/** The same, but if there is no crate, a guard goes: the hold has to be cleared somehow when there is nowhere to unload. */
export const nextOut = (cargo: readonly CargoItem[]): number => {
  const crate = nextCrate(cargo);
  return crate >= 0 ? crate : cargo.map((c) => c.guard !== undefined).lastIndexOf(true);
};

/** How much of each flight stat is left at a given load (0 = empty, 1 = full). */
export function loadFactors(load: number): { speed: number; accel: number; turn: number } {
  const l = clamp01(load);
  const p = SHIP.fullLoadPenalty;
  return { speed: 1 - p.speed * l, accel: 1 - p.accel * l, turn: 1 - p.turn * l };
}
