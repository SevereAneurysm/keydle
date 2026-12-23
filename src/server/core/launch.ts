// Which data a puzzle belongs to: the real game, or the preview before launch.
//
// Players and scores are shared by every subreddit Keydle runs in: the same melody, one attempt,
// one streak and one leaderboard. Before launch day, all of that goes under `preview:` instead,
// so test games work in full but never count. On launch day everyone starts from zero.

import type { Launch } from '../../shared/daily.ts';
import { withPrefix, type Kv } from './kv.ts';

export type Stores = { live: Kv; preview: Kv };

export const storesFrom = (shared: Kv): Stores => ({
  live: shared,
  preview: withPrefix(shared, 'preview:'),
});

/** Where a puzzle's data lives. Without a launch date, everything is a preview. */
export const storeFor = (stores: Stores, puzzle: number, launch: Launch): Kv =>
  launch !== undefined && puzzle >= launch ? stores.live : stores.preview;
