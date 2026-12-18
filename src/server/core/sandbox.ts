// SANDBOX BUILD ONLY (branch `sandbox`, app `keydle-sandbox`).
//
// In the real app, "today's puzzle" comes from the date (see shared/daily.ts).
// In the sandbox it is a counter in Redis, so a moderator can start a new puzzle
// whenever they like from the subreddit menu ("Sandbox: new Keydle").
// The sandbox has its own Redis, so none of this touches the real app's data.

import type { Kv } from './kv.ts';

const COUNTER_KEY = 'sandbox:puzzle';

/** The sandbox's "today": the newest puzzle made from the menu (1 before any). */
export const currentPuzzle = async (kv: Kv): Promise<number> => {
  const n = Number.parseInt((await kv.get(COUNTER_KEY)) ?? '', 10);
  return Number.isInteger(n) && n > 0 ? n : 1;
};

/** Moves the sandbox on to a new puzzle and returns its number. */
export const nextPuzzle = async (kv: Kv): Promise<number> => {
  const n = await kv.incrBy(COUNTER_KEY, 1);
  // A fresh install counts as puzzle 1 already, so the first new one is 2.
  return n < 2 ? kv.incrBy(COUNTER_KEY, 1) : n;
};
