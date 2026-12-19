import { SHIP } from '../config/ship';
import { clamp01 } from '../core/math';

export interface CargoItem {
  name: string;
  kind: 'person' | 'prop';
  massKg: number;
  value: number;
}

export const cargoMass = (cargo: readonly CargoItem[]): number => cargo.reduce((sum, c) => sum + c.massKg, 0);
export const fitsAboard = (cargo: readonly CargoItem[], massKg: number, capacityKg: number = SHIP.capacityKg): boolean =>
  cargoMass(cargo) + massKg <= capacityKg;

/** How much of each flight stat is left at a given load (0 = empty, 1 = full). */
export function loadFactors(load: number): { speed: number; accel: number; turn: number } {
  const l = clamp01(load);
  const p = SHIP.fullLoadPenalty;
  return { speed: 1 - p.speed * l, accel: 1 - p.accel * l, turn: 1 - p.turn * l };
}
