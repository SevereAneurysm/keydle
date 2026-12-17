import { randomUUID } from 'node:crypto';
import { Hono, type Context } from 'hono';
import { context, reddit, redis } from '@devvit/web/server';
import { isT2 } from '@devvit/web/shared';
import type {
  CommentResponse,
  DailyResult,
  DailyState,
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
import {
  buildComment,
  cleanSettings,
  COMMENT_MAX_LENGTH,
  DEFAULT_SETTINGS,
  gradeAttempt,
  LISTENS_PER_DAILY,
  multiplier,
  pointsFor,
  ZEN_LIVES,
  ZEN_PASS_ACCURACY,
  type Settings,
} from '../../shared/game.ts';
import { puzzleNumber } from '../../shared/daily.ts';
import { DAILY_LENGTH, dailyMelody, zenMelody } from '../../shared/melody.ts';
import { isOnKeyboard } from '../../shared/music.ts';
import { puzzleForPost, todayUrl } from '../core/posts.ts';
import {
  cacheName,
  forgetUser,
  getSalt,
  getSettings,
  getStats,
  keys,
  PUZZLE_DATA_TTL,
  readJson,
  recordDaily,
  recordZen,
  saveSettings,
  writeJson,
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

type Attempt = {
  settings: Settings;
  listens: number;
  playing: boolean;
  played?: number[];
};

const isAttempt = (v: unknown): v is Attempt =>
  isObject(v) &&
  isObject(v.settings) &&
  typeof v.listens === 'number' &&
  typeof v.playing === 'boolean';

const isResult = (v: unknown): v is DailyResult =>
  isObject(v) &&
  typeof v.puzzle === 'number' &&
  Array.isArray(v.marks) &&
  typeof v.points === 'number';

type ZenRun = {
  seed: string;
  settings: Settings;
  index: number;
  score: number;
  lives: number;
};

const isZenRun = (v: unknown): v is ZenRun =>
  isObject(v) &&
  typeof v.seed === 'string' &&
  typeof v.index === 'number' &&
  typeof v.lives === 'number';

const readBody = async (c: Context): Promise<Record<string, unknown>> => {
  try {
    const body: unknown = await c.req.json();
    return isObject(body) ? body : {};
  } catch {
    return {};
  }
};

/** Played notes must be a list of keys on the keyboard, exactly as long as the melody. */
const readPlayed = (value: unknown, length: number): number[] | undefined => {
  if (!Array.isArray(value) || value.length !== length) return undefined;
  const notes: number[] = [];
  for (const v of value) {
    if (typeof v !== 'number' || !isOnKeyboard(v)) return undefined;
    notes.push(v);
  }
  return notes;
};

const dailyState = async (
  puzzle: number,
  today: number,
  userId: string | undefined
): Promise<DailyState> => {
  const melody = dailyMelody(await getSalt(), puzzle);
  if (userId) {
    const result = await readJson(keys.result(puzzle, userId), isResult);
    if (result) return { status: 'done', result, melody };
  }
  // An attempt started just before midnight UTC can still be finished afterwards.
  const attempt =
    userId && puzzle >= today - 1
      ? await readJson(keys.attempt(puzzle, userId), isAttempt)
      : undefined;
  if (attempt?.playing) {
    return {
      status: 'playing',
      settings: cleanSettings(attempt.settings),
      melody,
      played: attempt.played ?? [],
    };
  }
  if (attempt) {
    return {
      status: 'listening',
      settings: cleanSettings(attempt.settings),
      listens: attempt.listens,
      melody,
    };
  }
  if (puzzle < today) return { status: 'missed', melody };
  return { status: 'new' };
};

/**
 * Shared checks for the daily endpoints: logged in, and this post is today's puzzle
 * (or yesterday's, for finishing an attempt started before midnight UTC).
 */
const dailyContext = async (c: Context, allowYesterday = true) => {
  const userId = context.userId;
  if (!userId) return { error: needLogin(c) };
  const today = puzzleNumber();
  const puzzle = await puzzleForPost(context.postId);
  const open = puzzle === today || (allowYesterday && puzzle === today - 1);
  if (!open)
    return {
      error: badRequest(
        c,
        'This puzzle has finished. Today’s Keydle is a new post.'
      ),
    };
  return { userId, today, puzzle };
};

// ---------- Init ----------

api.get('/init', async (c) => {
  const userId = context.userId;
  const today = puzzleNumber();
  const puzzle = await puzzleForPost(context.postId);
  const [settings, stats, daily, link] = await Promise.all([
    userId ? getSettings(userId) : Promise.resolve(DEFAULT_SETTINGS),
    userId
      ? getStats(userId, today)
      : Promise.resolve({
          points: 0,
          played: 0,
          streak: 0,
          bestStreak: 0,
          zenBest: 0,
        }),
    dailyState(puzzle, today, userId),
    puzzle === today ? Promise.resolve(null) : todayUrl(today),
  ]);
  return c.json<InitResponse>({
    type: 'init',
    puzzle,
    today,
    todayUrl: link,
    loggedIn: Boolean(userId),
    settings,
    stats,
    daily,
  });
});

api.post('/settings', async (c) => {
  const userId = context.userId;
  if (!userId) return needLogin(c);
  const settings = cleanSettings((await readBody(c)).settings);
  await saveSettings(userId, settings);
  return c.json<SettingsResponse>({ settings });
});

// ---------- Daily ----------

/** Locks the player's settings for today and hands over the melody. */
api.post('/daily/start', async (c) => {
  const ctx = await dailyContext(c, false);
  if ('error' in ctx) return ctx.error;
  const { userId, today, puzzle } = ctx;
  const current = await dailyState(puzzle, today, userId);
  if (current.status !== 'new')
    return c.json<DailyStateResponse>({ daily: current });

  const settings = cleanSettings((await readBody(c)).settings);
  await saveSettings(userId, settings);
  await writeJson(
    keys.attempt(puzzle, userId),
    { settings, listens: 0, playing: false },
    2 * 24 * 60 * 60
  );
  return c.json<DailyStateResponse>({
    daily: await dailyState(puzzle, today, userId),
  });
});

/** Uses up one of the three listens. */
api.post('/daily/listen', async (c) => {
  const ctx = await dailyContext(c);
  if ('error' in ctx) return ctx.error;
  const key = keys.attempt(ctx.puzzle, ctx.userId);
  const attempt = await readJson(key, isAttempt);
  if (!attempt || attempt.playing)
    return badRequest(c, 'Listening is over for today.');
  if (attempt.listens >= LISTENS_PER_DAILY)
    return badRequest(c, 'You have used all three listens.');
  const updated = { ...attempt, listens: attempt.listens + 1 };
  await writeJson(key, updated, 2 * 24 * 60 * 60);
  return c.json<ListenResponse>({ listens: updated.listens });
});

/** Ends listening. From now on, every key press counts. */
api.post('/daily/ready', async (c) => {
  const ctx = await dailyContext(c);
  if ('error' in ctx) return ctx.error;
  const key = keys.attempt(ctx.puzzle, ctx.userId);
  const attempt = await readJson(key, isAttempt);
  if (attempt && !attempt.playing) {
    await writeJson(key, { ...attempt, playing: true }, 2 * 24 * 60 * 60);
  }
  return c.json<DailyStateResponse>({
    daily: await dailyState(ctx.puzzle, ctx.today, ctx.userId),
  });
});

/** Saves one key press as it happens, so a wrong key can't be undone by reopening the post. */
api.post('/daily/press', async (c) => {
  const ctx = await dailyContext(c);
  if ('error' in ctx) return ctx.error;
  const key = keys.attempt(ctx.puzzle, ctx.userId);
  const attempt = await readJson(key, isAttempt);
  if (!attempt || !attempt.playing)
    return badRequest(c, 'Not playing right now.');
  const body = await readBody(c);
  const played = attempt.played ?? [];
  if (
    body.index === played.length &&
    played.length < DAILY_LENGTH &&
    typeof body.midi === 'number' &&
    isOnKeyboard(body.midi)
  ) {
    await writeJson(
      key,
      { ...attempt, played: [...played, body.midi] },
      2 * 24 * 60 * 60
    );
    return c.json<PressResponse>({ saved: played.length + 1 });
  }
  return c.json<PressResponse>({ saved: played.length });
});

api.post('/daily/submit', async (c) => {
  const ctx = await dailyContext(c);
  if ('error' in ctx) return ctx.error;
  const { userId, today, puzzle } = ctx;

  const current = await dailyState(puzzle, today, userId);
  if (current.status === 'done') {
    return c.json<SubmitResponse>({
      daily: current,
      stats: await getStats(userId, today),
    });
  }
  if (current.status !== 'listening' && current.status !== 'playing') {
    return badRequest(c, 'Start today’s puzzle first.');
  }

  const melody = current.melody;
  const sent = readPlayed((await readBody(c)).played, melody.notes.length);
  if (!sent) return badRequest(c, `Play exactly ${melody.notes.length} notes.`);
  // Notes already saved press-by-press can't be changed.
  const saved =
    current.status === 'playing' ? current.played.slice(0, sent.length) : [];
  const played = [...saved, ...sent.slice(saved.length)];

  // Only one submission per player per day.
  const lockKey = `${keys.result(puzzle, userId)}:lock`;
  const claim = await redis.incrBy(lockKey, 1);
  await redis.expire(lockKey, 60);
  if (claim !== 1) {
    // A second submit (double tap, second tab): hand back the first one's result if it's in.
    const again = await dailyState(puzzle, today, userId);
    if (again.status === 'done') {
      return c.json<SubmitResponse>({
        daily: again,
        stats: await getStats(userId, today),
      });
    }
    return c.json<ErrorResponse>(
      { status: 'error', message: 'Your answer is already being marked.' },
      409
    );
  }

  const grade = gradeAttempt(
    melody.notes.map((n) => n.midi),
    played
  );
  const mult = multiplier(current.settings);
  const result: DailyResult = {
    puzzle,
    played,
    marks: grade.marks,
    points: pointsFor(grade.fraction, mult),
    accuracy: grade.accuracy,
    multiplier: mult,
    settings: current.settings,
    commented: false,
  };
  await writeJson(keys.result(puzzle, userId), result, PUZZLE_DATA_TTL);
  await redis.del(keys.attempt(puzzle, userId));
  await recordDaily(userId, result);

  return c.json<SubmitResponse>({
    daily: { status: 'done', result, melody },
    stats: await getStats(userId, today),
  });
});

/** Posts the player's result as a comment on this post, from their own account. */
api.post('/daily/comment', async (c) => {
  const userId = context.userId;
  const postId = context.postId;
  if (!userId) return needLogin(c);
  if (!postId) return badRequest(c, 'Open a Keydle post to share your result.');
  const puzzle = await puzzleForPost(postId);
  const key = keys.result(puzzle, userId);
  const result = await readJson(key, isResult);
  if (!result)
    return badRequest(c, 'Finish the puzzle before sharing your result.');
  if (result.commented)
    return badRequest(c, 'You have already shared this result.');

  const body = await readBody(c);
  if (body.text !== undefined && typeof body.text !== 'string')
    return badRequest(c, 'Your comment must be text.');
  const text = typeof body.text === 'string' ? body.text : '';
  if (text.length > COMMENT_MAX_LENGTH)
    return badRequest(
      c,
      `Keep your comment to ${COMMENT_MAX_LENGTH} characters or fewer.`
    );

  // One comment per result, even with a double tap or two tabs open.
  const lockKey = `${key}:comment-lock`;
  const claim = await redis.incrBy(lockKey, 1);
  await redis.expire(lockKey, 60);
  if (claim !== 1)
    return c.json<ErrorResponse>(
      { status: 'error', message: 'Your comment is already being posted.' },
      409
    );

  let comment;
  try {
    comment = await reddit.submitComment({
      id: postId,
      text: buildComment(text, {
        ...result,
        settings: cleanSettings(result.settings),
      }),
      runAs: 'USER',
    });
  } catch (error) {
    await redis.del(lockKey);
    throw error;
  }
  await writeJson(key, { ...result, commented: true }, PUZZLE_DATA_TTL);
  return c.json<CommentResponse>({
    url: comment.permalink
      ? `https://www.reddit.com${comment.permalink}`
      : null,
  });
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
          await forgetUser(id, today);
          return;
        }
        names.set(id, user.username);
        await cacheName(id, user.username);
      } catch (error) {
        // A failed lookup is not proof the account is gone: skip this row, keep the data.
        console.error('Username lookup failed', error);
      }
    })
  );
  return names;
};

api.get('/leaderboard', async (c) => {
  const today = puzzleNumber();
  const puzzle = await puzzleForPost(context.postId);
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
  const settings = cleanSettings((await readBody(c)).settings);
  const run: ZenRun = {
    seed: randomUUID(),
    settings,
    index: 0,
    score: 0,
    lives: ZEN_LIVES,
  };
  await writeJson(keys.zenRun(userId), run, 24 * 60 * 60);
  const stats = await getStats(userId, puzzleNumber());
  return c.json<ZenStartResponse>({
    seed: run.seed,
    lives: run.lives,
    score: 0,
    index: 0,
    best: stats.zenBest,
  });
});

api.post('/zen/phrase', async (c) => {
  const userId = context.userId;
  if (!userId) return needLogin(c);
  const run = await readJson(keys.zenRun(userId), isZenRun);
  if (!run) return badRequest(c, 'Start a new Zen run.');
  const body = await readBody(c);
  if (body.index !== run.index)
    return badRequest(c, 'That phrase is out of order. Start a new Zen run.');

  const melody = zenMelody(run.seed, run.index);
  const played = readPlayed(body.played, melody.notes.length);
  if (!played)
    return badRequest(c, `Play exactly ${melody.notes.length} notes.`);

  // Each phrase is marked once, even if it's sent twice.
  const lockKey = `${keys.zenRun(userId)}:${run.seed}:${run.index}`;
  const claim = await redis.incrBy(lockKey, 1);
  await redis.expire(lockKey, 60);
  if (claim !== 1)
    return c.json<ErrorResponse>(
      { status: 'error', message: 'That phrase was already marked.' },
      409
    );

  const grade = gradeAttempt(
    melody.notes.map((n) => n.midi),
    played
  );
  const points = pointsFor(
    grade.fraction,
    multiplier(cleanSettings(run.settings))
  );
  const lostLife = grade.accuracy < ZEN_PASS_ACCURACY;
  const next: ZenRun = {
    ...run,
    index: run.index + 1,
    score: run.score + points,
    lives: run.lives - (lostLife ? 1 : 0),
  };
  const gameOver = next.lives <= 0;
  const { best, newBest } = await recordZen(userId, next.score);
  if (gameOver) await redis.del(keys.zenRun(userId));
  else await writeJson(keys.zenRun(userId), next, 24 * 60 * 60);

  return c.json<ZenPhraseResponse>({
    marks: grade.marks,
    accuracy: grade.accuracy,
    points,
    score: next.score,
    lives: next.lives,
    lostLife,
    gameOver,
    nextIndex: next.index,
    best,
    newBest,
  });
});
