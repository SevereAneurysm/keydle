// Wires Keydle's post logic to the real Devvit clients.

import { context, reddit, redis } from '@devvit/web/server';
import type { PostDeps } from './posts.ts';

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
