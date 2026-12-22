import { randomUUID } from 'node:crypto';
import { Hono, type Context } from 'hono';
import { context, reddit, redis } from '@devvit/web/server';
import { isT2 } from '@devvit/web/shared';
import type {
  CommentResponse,
  DailyStateResponse,
  ErrorResponse,
  InitResponse,
  LeaderboardEntry,
  LeaderboardResponse,
  ListenResponse,
  PressResponse,
  SettingsResponse,
  SubmitResponse,
  ZenPhraseResponse,
  ZenStartResponse,
} from '../../shared/api.ts';
import { cleanSettings, DEFAULT_SETTINGS } from '../../shared/game.ts';
import {
  commentOnResult,
  dailyState,
  listenDaily,
  pressDaily,
  readyDaily,
  startDaily,
  submitDaily,
  startZen,
  zenPhrase,
  type DailyCtx,
  type Outcome,
} from '../core/play.ts';
import { puzzleForPost, todayUrl } from '../core/posts.ts';
import { currentPuzzle } from '../core/sandbox.ts';
import {
  cacheName,
  forgetUser,
  getSettings,
  getStats,
  keys,
  saveSettings,
} from '../core/store.ts';

export const api = new Hono();

// ---------- Helpers ----------

const badRequest = (c: Context, message: string) =>
  c.json<ErrorResponse>({ status: 'error', message }, 400);

const needLogin = (c: Context) =>
  c.json<ErrorResponse>(
    { status: 'error', message: 'Log in to Reddit to play Keydle.' },
    401
  );

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null;

const readBody = async (c: Context): Promise<Record<string, unknown>> => {
  try {
    const body: unknown = await c.req.json();
    return isObject(body) ? body : {};
  } catch {
    return {};
  }
};

/** Sends an Outcome: the value on success, an ErrorResponse otherwise. */
const reply = <T, R>(
  c: Context,
  outcome: Outcome<T>,
  toBody: (value: T) => R
) =>
  outcome.ok
    ? c.json<R>(toBody(outcome.value))
    : c.json<ErrorResponse>(
        { status: 'error', message: outcome.message },
        outcome.status
      );

// Sandbox: "today" is the sandbox counter, not the date.
const puzzleNumber = () => currentPuzzle(redis);

const thisPuzzle = async () =>
  puzzleForPost(redis, context.postId, context.postData, await puzzleNumber());

// Sandbox: a puzzle is called by its sandbox counter ("Keydle sandbox #n").
const communityNumber = async (puzzle: number): Promise<number> => puzzle;

/** The logged-in player, the puzzle this post belongs to, and today's puzzle. */
const dailyCtx = async (): Promise<DailyCtx | undefined> => {
  const userId = context.userId;
  if (!userId) return undefined;
  return { userId, puzzle: await thisPuzzle(), today: await puzzleNumber() };
};

// ---------- Init ----------

api.get('/init', async (c) => {
  const userId = context.userId;
  const today = await puzzleNumber();
  const puzzle = await thisPuzzle();
  const [settings, stats, daily, link] = await Promise.all([
    userId ? getSettings(redis, userId) : Promise.resolve(DEFAULT_SETTINGS),
    userId
      ? getStats(redis, userId, today)
      : Promise.resolve({
          points: 0,
          played: 0,
          streak: 0,
          bestStreak: 0,
          zenBest: 0,
        }),
    dailyState(redis, puzzle, today, userId),
    puzzle === today
      ? Promise.resolve(null)
      : todayUrl(redis, context.subredditName, today),
  ]);
  return c.json<InitResponse>({
    type: 'init',
    puzzle,
    number: await communityNumber(puzzle),
    today,
    todayUrl: link,
    loggedIn: Boolean(userId),
    settings,
    stats,
    daily,
  });
});

/**
 * Saves the player's preferred settings for next time.
 * A daily or Zen run already in progress keeps the settings it was started with.
 */
api.post('/settings', async (c) => {
  const userId = context.userId;
  if (!userId) return needLogin(c);
  const settings = cleanSettings((await readBody(c)).settings);
  await saveSettings(redis, userId, settings);
  return c.json<SettingsResponse>({ settings });
});

// ---------- Daily ----------

/** Locks the player's settings for today and hands over the melody. */
api.post('/daily/start', async (c) => {
  const ctx = await dailyCtx();
  if (!ctx) return needLogin(c);
  const body = await readBody(c);
  return reply(c, await startDaily(redis, ctx, body.settings), (daily) => ({
    daily,
  }));
});

/** Uses up one of the three listens. */
api.post('/daily/listen', async (c) => {
  const ctx = await dailyCtx();
  if (!ctx) return needLogin(c);
  return reply<{ listens: number }, ListenResponse>(
    c,
    await listenDaily(redis, ctx),
    (v) => v
  );
});

/** Ends listening. From now on, every key press counts. */
api.post('/daily/ready', async (c) => {
  const ctx = await dailyCtx();
  if (!ctx) return needLogin(c);
  return reply(
    c,
    await readyDaily(redis, ctx),
    (daily): DailyStateResponse => ({ daily })
  );
});

/** Saves one key press as it happens, so a wrong key can't be undone by reopening the post. */
api.post('/daily/press', async (c) => {
  const ctx = await dailyCtx();
  if (!ctx) return needLogin(c);
  const body = await readBody(c);
  return reply<{ saved: number }, PressResponse>(
    c,
    await pressDaily(redis, ctx, body.index, body.midi),
    (v) => v
  );
});

api.post('/daily/submit', async (c) => {
  const ctx = await dailyCtx();
  if (!ctx) return needLogin(c);
  const body = await readBody(c);
  return reply(
    c,
    await submitDaily(redis, ctx, body.played),
    (v): SubmitResponse => v
  );
});

/**
 * Posts the player's result as a comment on this post, from their own account (runAs USER).
 * Only called when the player presses "Post comment"; Keydle never comments on its own.
 */
api.post('/daily/comment', async (c) => {
  const userId = context.userId;
  const postId = context.postId;
  if (!userId) return needLogin(c);
  if (!postId) return badRequest(c, 'Open a Keydle post to share your result.');
  const body = await readBody(c);
  const puzzle = await thisPuzzle();
  const outcome = await commentOnResult(
    redis,
    userId,
    puzzle,
    body.text,
    (text) => reddit.submitComment({ id: postId, text, runAs: 'USER' }),
    await communityNumber(puzzle)
  );
  return reply(c, outcome, (v): CommentResponse => v);
});

// ---------- Leaderboards ----------

/** Turns user IDs into usernames. Users Reddit no longer knows are removed from Keydle. */
const usernames = async (
  ids: string[],
  today: number
): Promise<Map<string, string>> => {
  const names = new Map<string, string>();
  if (ids.length === 0) return names;
  const cached = await redis.mGet(ids.map((id) => keys.name(id)));
  await Promise.all(
    ids.map(async (id, i) => {
      const hit = cached[i];
      if (hit) {
        names.set(id, hit);
        return;
      }
      if (!isT2(id)) return;
      try {
        const user = await reddit.getUserById(id);
        if (!user) {
          await forgetUser(redis, id, today);
          return;
        }
        names.set(id, user.username);
        await cacheName(redis, id, user.username);
      } catch (error) {
        // A failed lookup is not proof the account is gone: skip this row, keep the data.
        console.error('Username lookup failed', error);
      }
    })
  );
  return names;
};

api.get('/leaderboard', async (c) => {
  const today = await puzzleNumber();
  const puzzle = await thisPuzzle();
  const top = (key: string) =>
    redis.zRange(key, 0, 9, { by: 'rank', reverse: true });
  const [day, allTime, zen, players] = await Promise.all([
    top(keys.dayScores(puzzle)),
    top(keys.lifetime()),
    top(keys.zenBoard()),
    redis.zCard(keys.dayScores(puzzle)),
  ]);
  const names = await usernames(
    [...new Set([...day, ...allTime, ...zen].map((e) => e.member))],
    today
  );
  const toEntries = (
    rows: { member: string; score: number }[]
  ): LeaderboardEntry[] =>
    rows
      .flatMap((row) => {
        const username = names.get(row.member);
        return username
          ? [
              {
                username,
                score: row.score,
                me: row.member === context.userId,
                rank: 0,
              },
            ]
          : [];
      })
      .map((entry, i) => ({ ...entry, rank: i + 1 }));
  return c.json<LeaderboardResponse>({
    puzzle,
    number: await communityNumber(puzzle),
    players,
    today: toEntries(day),
    allTime: toEntries(allTime),
    zen: toEntries(zen),
  });
});

// ---------- Zen ----------

api.post('/zen/start', async (c) => {
  const userId = context.userId;
  if (!userId) return needLogin(c);
  const body = await readBody(c);
  return c.json<ZenStartResponse>(
    await startZen(
      redis,
      userId,
      await puzzleNumber(),
      randomUUID(),
      body.settings
    )
  );
});

api.post('/zen/phrase', async (c) => {
  const userId = context.userId;
  if (!userId) return needLogin(c);
  const body = await readBody(c);
  return reply(
    c,
    await zenPhrase(redis, userId, body.index, body.played),
    (v): ZenPhraseResponse => v
  );
});
