import { dance } from './dance';
import { defend, takeAim } from './defend';
import { escape } from './escape';
import { fleeShip } from './fleeShip';
import { followOrders } from './followOrders';
import { glance } from './glance';
import { graze } from './graze';
import { greet } from './greet';
import { assail, honor, present, scatter } from './guard';
import { hideInShelter } from './hideInShelter';
import { film, investigate } from './investigate';
import { patrol } from './patrol';
import { rally } from './rally';
import { retreat } from './retreat';
import { stare } from './stare';
import type { Behavior } from './types';
import { wander } from './wander';

/** Register new behaviors here, and archetypes can use them by name. */
export const BEHAVIORS = { wander, patrol, rally, graze, takeAim, defend, dance, greet, glance, stare, investigate, film, retreat, hideInShelter, fleeShip, followOrders, escape, honor, present, assail, scatter } satisfies Record<string, Behavior>;
export type BehaviorId = keyof typeof BEHAVIORS;
