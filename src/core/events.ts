import type { SpillKind } from '../config/spills';
import type { Force } from '../config/pursuers';

/** Things the simulation reports, for the HUD (and later audio) to react to. */
export type SimEvent =
  | { type: 'lift-started'; name: string }
  | { type: 'dropped'; name: string }
  | { type: 'captured'; name: string }
  | { type: 'hold-full' }
  | { type: 'too-heavy'; name: string }
  | { type: 'vehicle-damaged'; name: string }
  | { type: 'vehicle-wrecked'; name: string }
  | { type: 'vehicle-stranded'; name: string }
  | { type: 'crate-dropped'; name: string }
  | { type: 'tank-burst'; name: string; spill: SpillKind }
  | { type: 'found'; name: string }
  | { type: 'find-secured'; name: string }
  | { type: 'structure-damaged'; name: string }
  | { type: 'structure-wrecked'; name: string; people: number }
  | { type: 'hid'; name: string; place: string }
  | { type: 'unloaded'; name: string; value: number }
  | { type: 'quota-met' }
  | { type: 'called'; name: string }
  | { type: 'fbi-called' }
  | { type: 'pursuer-arrived'; name: string; force: Force }
  | { type: 'spotted'; by: Force }
  | { type: 'militia-rallying'; place: string }
  | { type: 'militia-foiled' }
  | { type: 'militia-formed' }
  | { type: 'lost-them' }
  | { type: 'shot-fired' }
  | { type: 'ship-hit'; damage: number }
  | { type: 'shot-down' }
  | { type: 'ended'; won: boolean };
