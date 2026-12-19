export const LOOP = {
  stepSec: 1 / 60,
  /** Longest frame we try to catch up on, so a hitch can't snowball. */
  maxFrameSec: 0.1,
} as const;
