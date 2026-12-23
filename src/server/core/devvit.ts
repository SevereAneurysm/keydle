// Wires Keydle's server logic to the real Devvit clients.

import { context, reddit, redis, settings } from '@devvit/web/server';
import { isT2 } from '@devvit/web/shared';
import { parseLaunchDate, type Launch } from '../../shared/daily.ts';
import { storesFrom } from './launch.ts';
import type { PostDeps } from './posts.ts';
import type { AccountCheck } from './store.ts';

/** Players and scores, shared by every subreddit Keydle runs in. */
export const stores = storesFrom(redis.global);

/** Launch day, from the app's `launchDate` setting (`npx devvit settings set launchDate`). */
export const getLaunch = async (): Promise<Launch> => {
  const text = await settings.get<string>('launchDate');
  if (!text) return undefined;
  const launch = parseLaunchDate(text);
  if (launch === undefined)
    console.error(
      `launchDate "${text}" isn't a date like 2027-01-05, so Keydle stays in preview`
    );
  return launch;
};

export const postDeps = async (): Promise<PostDeps> => ({
  kv: redis,
  subredditName: context.subredditName,
  launch: await getLaunch(),
  submitPost: async ({ puzzle, title, text }) => {
    const post = await reddit.submitCustomPost({
      subredditName: context.subredditName,
      title,
      entry: 'default',
      postData: { puzzle },
      textFallback: { text },
    });
    return { id: post.id, permalink: post.permalink };
  },
});

/** Asks Reddit whether an account still exists. A failed call is 'unknown', never 'gone'. */
export const checkAccount = async (userId: string): Promise<AccountCheck> => {
  if (!isT2(userId)) return 'unknown';
  try {
    return (await reddit.getUserById(userId)) ? 'exists' : 'gone';
  } catch (error) {
    console.error('Account check failed', error);
    return 'unknown';
  }
};
