import type { SpillKind } from '../config/spills';
import type { Force } from '../config/pursuers';
import type { CargoItem } from '../systems/payload';

/** What ended a disguise. */
export type DisguiseBreak = 'done' | 'beam' | 'drop' | 'moved' | 'hit' | 'skeptic' | 'empty';
/** Why it couldn't be put on. */
export type DisguiseRefusal = 'beam' | 'watched' | 'charging' | 'moving';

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
  | { type: 'structure-wrecked'; name: string; people: number; blast?: boolean }
  | { type: 'hid'; name: string; place: string }
  | { type: 'unloaded'; name: string; value: number; kind: CargoItem['kind'] }
  | { type: 'arrived'; place: string; remnant: boolean }
  | { type: 'orders' }
  | { type: 'request-done'; label: string; credits: number }
  | { type: 'exit-closed'; briefed: boolean }
  | { type: 'quota-met'; aboard: boolean }
  | { type: 'mothership-left'; next: string; recalled: boolean }
  /** On board: a cell's field gave way, somebody got into an airlock, and it opened. */
  | { type: 'cell-failed'; left: number }
  | { type: 'airlock-cycling' }
  | { type: 'escaped'; people: number; animals: number; first: boolean }
  /** On board once more: the tribute, the trap, and what becomes of the mothership. */
  | { type: 'tribute-paid' }
  | { type: 'trap-sprung'; early: boolean }
  | { type: 'airlock-cracked' }
  | { type: 'airlock-blown'; left: number; people: number }
  | { type: 'core-failing' }
  | { type: 'rumble' }
  | { type: 'got-out' }
  | { type: 'mothership-exploded' }
  | { type: 'called'; name: string }
  | { type: 'filmed'; name: string }
  | { type: 'disguise-on'; name: string }
  | { type: 'disguise-off'; name: string; why: DisguiseBreak; by?: string }
  | { type: 'disguise-refused'; why: DisguiseRefusal }
  | { type: 'fbi-called' }
  | { type: 'pursuer-arrived'; name: string; force: Force }
  | { type: 'spotted'; by: Force }
  | { type: 'militia-rallying'; place: string }
  | { type: 'militia-foiled' }
  | { type: 'militia-formed' }
  | { type: 'lost-them' }
  | { type: 'shot-fired'; ray?: boolean }
  | { type: 'ship-hit'; damage: number }
  | { type: 'shot-down' }
  | { type: 'ended'; won: boolean };
