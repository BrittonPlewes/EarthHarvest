import { dance } from './dance';
import { fleeShip } from './fleeShip';
import { followOrders } from './followOrders';
import { glance } from './glance';
import { greet } from './greet';
import { hideInShelter } from './hideInShelter';
import { retreat } from './retreat';
import { stare } from './stare';
import type { Behavior } from './types';
import { wander } from './wander';

/** Register new behaviors here, and archetypes can use them by name. */
export const BEHAVIORS = { wander, dance, greet, glance, stare, retreat, hideInShelter, fleeShip, followOrders } satisfies Record<string, Behavior>;
export type BehaviorId = keyof typeof BEHAVIORS;
