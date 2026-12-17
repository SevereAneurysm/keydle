import { Hono } from 'hono';
import { postDeps } from '../core/devvit.ts';
import { ensureDailyPost } from '../core/posts.ts';

export const scheduler = new Hono();

/**
 * Runs every hour (see devvit.json). The first run after 00:00 UTC posts the new puzzle;
 * later runs do nothing unless an earlier attempt failed.
 */
scheduler.post('/daily-post', async (c) => {
  try {
    await ensureDailyPost(postDeps());
  } catch (error) {
    console.error('Scheduled daily post failed', error);
  }
  return c.json({}, 200);
});
