import { Hono } from 'hono';
import type { UiResponse } from '@devvit/web/shared';
import { redis } from '@devvit/web/server';
import { displayNumber, puzzleNumber } from '../../shared/daily.ts';
import { postDeps } from '../core/devvit.ts';
import { ensureDailyPost } from '../core/posts.ts';
import { getFirstPuzzle, setFirstPuzzle } from '../core/store.ts';

export const forms = new Hono();

type RestartValues = { confirm?: boolean };

/** Confirmed "Restart at Keydle #1": today becomes #1 and is posted again with that number. */
forms.post('/restart-numbering', async (c) => {
  const { confirm } = await c.req.json<RestartValues>();
  if (confirm !== true) {
    return c.json<UiResponse>(
      { showToast: 'Nothing changed. Tick the box to restart at #1.' },
      200
    );
  }
  try {
    const today = puzzleNumber();
    if (displayNumber(today, await getFirstPuzzle(redis, today)) === 1) {
      return c.json<UiResponse>(
        { showToast: 'Today’s puzzle is already Keydle #1.' },
        200
      );
    }
    await setFirstPuzzle(redis, today);
    const post = await ensureDailyPost(postDeps(), today, true, true);
    return c.json<UiResponse>(
      {
        showToast:
          'Restarted at Keydle #1. You can delete the old post for today.',
        ...(post ? { navigateTo: post.url } : {}),
      },
      200
    );
  } catch (error) {
    console.error('Restarting numbering failed', error);
    return c.json<UiResponse>(
      { showToast: 'Couldn’t restart the numbering. Try again in a minute.' },
      400
    );
  }
});
