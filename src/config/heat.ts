/** Community heat: how stirred up the whole area is, from 0 to 1. */
export const HEAT = {
  /** Seconds someone in hiding needs to get a call through. */
  callSec: 6,
  perCall: 0.2,
  /** Lost per second, but only while no pursuer can see the ship. */
  decay: 0.004,
  /** Pursuers give up once heat is this far below the level that summoned them. */
  standDownMargin: 0.1,
  /** Pause between one pursuer setting off and the next. */
  dispatchSec: 5,
  /** Pause after a car is put out of action, before a replacement sets off. */
  replaceSec: 30,
} as const;

/** At `heat` and above, `count` of these pursuers are sent. Entries add up. */
export interface ResponseTier {
  heat: number;
  pursuer: string;
  count: number;
}
