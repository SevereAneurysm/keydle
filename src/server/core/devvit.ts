// Wires Keydle's post logic to the real Devvit clients.

import { context, reddit, redis } from '@devvit/web/server';
import { isT2 } from '@devvit/web/shared';
import type { PostDeps } from './posts.ts';
import type { AccountCheck } from './store.ts';

export const postDeps = (): PostDeps => ({
  kv: redis,
  subredditName: context.subredditName,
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
