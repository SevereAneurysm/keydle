import { Hono } from 'hono';
import type { UiResponse } from '@devvit/web/shared';
import { postDeps } from '../core/devvit.ts';
import { redis } from '@devvit/web/server';
import { ensureDailyPost } from '../core/posts.ts';
import { nextPuzzle } from '../core/sandbox.ts';

export const menu = new Hono();

/** Moderator menu: post today's Keydle now (or open it, if it already exists). */
menu.post('/post-daily', async (c) => {
  try {
    const post = await ensureDailyPost(postDeps(), undefined, true);
    if (!post) {
      return c.json<UiResponse>(
        { showToast: 'Today’s Keydle is being posted. Refresh in a moment.' },
        200
      );
    }
    return c.json<UiResponse>(
      {
        showToast: post.created
          ? 'Posted today’s Keydle'
          : 'Today’s Keydle is already posted',
        navigateTo: post.url,
      },
      200
    );
  } catch (error) {
    console.error('Error posting daily Keydle', error);
    return c.json<UiResponse>(
      { showToast: 'Couldn’t post today’s Keydle. Try again in a minute.' },
      400
    );
  }
});

/** Sandbox only: starts a brand-new puzzle and opens its post. */
menu.post('/new-puzzle', async (c) => {
  try {
    const puzzle = await nextPuzzle(redis);
    const post = await ensureDailyPost(postDeps(), puzzle, true);
    if (!post) {
      return c.json<UiResponse>(
        {
          showToast: `Sandbox Keydle #${puzzle} is being posted. Refresh in a moment.`,
        },
        200
      );
    }
    return c.json<UiResponse>(
      { showToast: `Posted sandbox Keydle #${puzzle}`, navigateTo: post.url },
      200
    );
  } catch (error) {
    console.error('Error posting sandbox Keydle', error);
    return c.json<UiResponse>(
      { showToast: 'Couldn’t post a new Keydle. Try again in a minute.' },
      400
    );
  }
});
