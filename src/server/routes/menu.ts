import { Hono } from 'hono';
import type { UiResponse } from '@devvit/web/shared';
import { redis } from '@devvit/web/server';
import { displayNumber, puzzleNumber } from '../../shared/daily.ts';
import { postDeps } from '../core/devvit.ts';
import { ensureDailyPost } from '../core/posts.ts';
import { getFirstPuzzle } from '../core/store.ts';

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

/** Moderator menu: asks for confirmation before restarting the numbering at #1. */
menu.post('/restart-numbering', async (c) => {
  const today = puzzleNumber();
  const current = displayNumber(today, await getFirstPuzzle(redis, today));
  return c.json<UiResponse>(
    {
      showForm: {
        name: 'restartNumbering',
        form: {
          title: 'Restart at Keydle #1',
          description: `Today’s puzzle is Keydle #${current}. Restarting makes it Keydle #1 and posts it again with the new number. Players keep their points, streaks and stats. You can delete the old post for today afterwards.`,
          acceptLabel: 'Restart at #1',
          fields: [
            {
              type: 'boolean',
              name: 'confirm',
              label: 'Yes, restart the numbering at #1',
            },
          ],
        },
      },
    },
    200
  );
});
