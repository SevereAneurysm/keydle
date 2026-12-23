// The game itself, on the server: daily attempts, comments and Zen runs.
// Routes in ../routes/api.ts are thin wrappers around these functions.
// Everything here takes a `Kv` so it can be tested without Devvit (see tests/server.test.ts).
//
// The server is the referee: it keeps the melody, the locked settings and every key press,
// and works out marks and points itself. Nothing the browser says about its score is used.

import type {
  DailyResult,
  DailyState,
  UserStats,
  ZenPhraseResponse,
  ZenStartResponse,
} from '../../shared/api.ts';
import {
  advanceZen,
  buildComment,
  cleanSettings,
  COMMENT_MAX_LENGTH,
  gradeAttempt,
  LISTENS_PER_DAILY,
  multiplier,
  pointsFor,
  ZEN_LIVES,
  type Settings,
} from '../../shared/game.ts';
import { DAILY_LENGTH, dailyMelody, zenMelody } from '../../shared/melody.ts';
import { isOnKeyboard } from '../../shared/music.ts';
import type { Kv } from './kv.ts';
import {
  getSalt,
  getStats,
  keys,
  PUZZLE_DATA_TTL,
  readJson,
  recordDaily,
  recordZen,
  rewriteJson,
  saveSettings,
  writeJson,
} from './store.ts';

/** HTTP statuses a core function can fail with (502: Reddit refused a call made for the player). */
export type FailStatus = 400 | 401 | 409 | 502;

/** A finished request, or an error with its HTTP status. */
export type Outcome<T> =
  { ok: true; value: T } | { ok: false; status: FailStatus; message: string };

const ok = <T>(value: T): Outcome<T> => ({ ok: true, value });
const fail = <T>(status: FailStatus, message: string): Outcome<T> => ({
  ok: false,
  status,
  message,
});

/** An attempt (and its saved key presses) lives two days: long enough to finish after midnight. */
export const ATTEMPT_TTL = 2 * 24 * 60 * 60;
const ZEN_RUN_TTL = 24 * 60 * 60;
const LOCK_SECONDS = 60;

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
  typeof v.lives === 'number' &&
  typeof v.score === 'number';

/** Played notes must be a list of keys on the keyboard, exactly as long as the melody. */
export const readPlayed = (
  value: unknown,
  length: number
): number[] | undefined => {
  if (!Array.isArray(value) || value.length !== length) return undefined;
  const notes: number[] = [];
  for (const v of value) {
    if (typeof v !== 'number' || !isOnKeyboard(v)) return undefined;
    notes.push(v);
  }
  return notes;
};

/** Takes a short lock. True for exactly one caller until it expires or is released. */
const claim = async (kv: Kv, key: string): Promise<boolean> => {
  const count = await kv.incrBy(key, 1);
  await kv.expire(key, LOCK_SECONDS);
  return count === 1;
};

// ---------- Daily ----------

/** Who is playing which puzzle, and what day it is now. */
export type DailyCtx = { userId: string; puzzle: number; today: number };

export const dailyState = async (
  kv: Kv,
  puzzle: number,
  today: number,
  userId: string | undefined
): Promise<DailyState> => {
  const melody = dailyMelody(await getSalt(kv), puzzle);
  if (userId) {
    const result = await readJson(kv, keys.result(puzzle, userId), isResult);
    if (result) return { status: 'done', result, melody };
  }
  // An attempt started just before midnight UTC can still be finished afterwards.
  const attempt =
    userId && puzzle >= today - 1
      ? await readJson(kv, keys.attempt(puzzle, userId), isAttempt)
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

/** Today's puzzle is open; yesterday's only for finishing an attempt started before midnight. */
export const puzzleIsOpen = (
  puzzle: number,
  today: number,
  allowYesterday: boolean
): boolean => puzzle === today || (allowYesterday && puzzle === today - 1);

/**
 * Starts the daily: locks the player's settings for this puzzle and hands over the melody.
 * If the puzzle is already started or finished, nothing changes.
 */
export const startDaily = async (
  kv: Kv,
  ctx: DailyCtx,
  settingsInput: unknown
): Promise<Outcome<DailyState>> => {
  const { userId, puzzle, today } = ctx;
  if (!puzzleIsOpen(puzzle, today, false))
    return fail(400, 'This puzzle has finished. Today’s Keydle is a new post.');
  const current = await dailyState(kv, puzzle, today, userId);
  if (current.status !== 'new') return ok(current);

  // Two tabs pressing Start at once: only the first one's settings count.
  if (!(await claim(kv, `${keys.attempt(puzzle, userId)}:start-lock`))) {
    const again = await dailyState(kv, puzzle, today, userId);
    return again.status === 'new'
      ? fail(409, 'Today’s puzzle is already starting.')
      : ok(again);
  }
  const settings = cleanSettings(settingsInput);
  await writeJson(
    kv,
    keys.attempt(puzzle, userId),
    { settings, listens: 0, playing: false },
    ATTEMPT_TTL
  );
  await saveSettings(kv, userId, settings);
  return ok(await dailyState(kv, puzzle, today, userId));
};

/** Uses up one of the three listens. */
export const listenDaily = async (
  kv: Kv,
  ctx: DailyCtx
): Promise<Outcome<{ listens: number }>> => {
  if (!puzzleIsOpen(ctx.puzzle, ctx.today, true))
    return fail(400, 'This puzzle has finished.');
  const key = keys.attempt(ctx.puzzle, ctx.userId);
  const attempt = await readJson(kv, key, isAttempt);
  if (!attempt || attempt.playing)
    return fail(400, 'Listening is over for today.');
  if (attempt.listens >= LISTENS_PER_DAILY)
    return fail(400, 'You have used all three listens.');
  // Two tabs listening at once use up one listen, not two.
  if (!(await claim(kv, `${key}:listen:${attempt.listens}`)))
    return ok({ listens: attempt.listens + 1 });
  const listens = attempt.listens + 1;
  await rewriteJson(kv, key, { ...attempt, listens }, ATTEMPT_TTL);
  return ok({ listens });
};

/** Ends listening. From now on, every key press counts. */
export const readyDaily = async (
  kv: Kv,
  ctx: DailyCtx
): Promise<Outcome<DailyState>> => {
  if (!puzzleIsOpen(ctx.puzzle, ctx.today, true))
    return fail(400, 'This puzzle has finished.');
  const key = keys.attempt(ctx.puzzle, ctx.userId);
  const attempt = await readJson(kv, key, isAttempt);
  if (attempt && !attempt.playing) {
    await rewriteJson(kv, key, { ...attempt, playing: true }, ATTEMPT_TTL);
  }
  return ok(await dailyState(kv, ctx.puzzle, ctx.today, ctx.userId));
};

/**
 * Saves one key press as it happens, so a wrong key can't be undone by reopening the post.
 * A press is only saved if it is the next one in order; the reply says how many are saved.
 */
export const pressDaily = async (
  kv: Kv,
  ctx: DailyCtx,
  index: unknown,
  midi: unknown
): Promise<Outcome<{ saved: number }>> => {
  if (!puzzleIsOpen(ctx.puzzle, ctx.today, true))
    return fail(400, 'This puzzle has finished.');
  const key = keys.attempt(ctx.puzzle, ctx.userId);
  const attempt = await readJson(kv, key, isAttempt);
  if (!attempt || !attempt.playing) return fail(400, 'Not playing right now.');
  const played = attempt.played ?? [];
  if (
    index === played.length &&
    played.length < DAILY_LENGTH &&
    typeof midi === 'number' &&
    isOnKeyboard(midi) &&
    // Two tabs pressing at once: the first press for each position wins.
    (await claim(kv, `${key}:press:${played.length}`))
  ) {
    await rewriteJson(
      kv,
      key,
      { ...attempt, played: [...played, midi] },
      ATTEMPT_TTL
    );
    return ok({ saved: played.length + 1 });
  }
  return ok({ saved: played.length });
};

/**
 * Marks the attempt. Notes already saved press by press win over what the browser sends,
 * and marks and points are always worked out here. Only one result per player per puzzle.
 */
export const submitDaily = async (
  kv: Kv,
  ctx: DailyCtx,
  playedInput: unknown
): Promise<Outcome<{ daily: DailyState; stats: UserStats }>> => {
  const { userId, today, puzzle } = ctx;
  if (!puzzleIsOpen(puzzle, today, true))
    return fail(400, 'This puzzle has finished.');

  const current = await dailyState(kv, puzzle, today, userId);
  if (current.status === 'done') {
    return ok({ daily: current, stats: await getStats(kv, userId, today) });
  }
  if (current.status !== 'listening' && current.status !== 'playing') {
    return fail(400, 'Start today’s puzzle first.');
  }

  const melody = current.melody;
  const sent = readPlayed(playedInput, melody.notes.length);
  if (!sent) return fail(400, `Play exactly ${melody.notes.length} notes.`);
  const saved =
    current.status === 'playing' ? current.played.slice(0, sent.length) : [];
  const played = [...saved, ...sent.slice(saved.length)];

  if (!(await claim(kv, `${keys.result(puzzle, userId)}:lock`))) {
    // A second submit (double tap, second tab): hand back the first one's result if it's in.
    const again = await dailyState(kv, puzzle, today, userId);
    if (again.status === 'done')
      return ok({ daily: again, stats: await getStats(kv, userId, today) });
    return fail(409, 'Your answer is already being marked.');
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
  await writeJson(kv, keys.result(puzzle, userId), result, PUZZLE_DATA_TTL);
  await kv.del(keys.attempt(puzzle, userId));
  await recordDaily(kv, userId, result);

  return ok({
    daily: { status: 'done', result, melody },
    stats: await getStats(kv, userId, today),
  });
};

// ---------- Comment ----------

/** Shown when Reddit refuses the player's comment; nothing is marked as shared. */
export const COMMENT_FAILED_MESSAGE =
  "Reddit didn't accept the comment. Try again in a moment.";

/**
 * Posts the player's result as a comment, through `post` (which runs as the user).
 * Only ever called from the player's explicit "Post comment" button.
 * At most one comment per result; text over the limit is refused, not cut.
 * If Reddit refuses, the error is logged and returned as a 502 so the player can retry.
 */
export const commentOnResult = async (
  kv: Kv,
  userId: string,
  puzzle: number,
  /** The number players see, or null before launch. */
  number: number | null,
  textInput: unknown,
  /** `scoreOnly`: the player added no words, so it must go under the pinned scores comment. */
  post: (
    text: string,
    scoreOnly: boolean
  ) => Promise<{ permalink?: string | undefined }>
): Promise<Outcome<{ url: string | null }>> => {
  const key = keys.result(puzzle, userId);
  const result = await readJson(kv, key, isResult);
  if (!result)
    return fail(400, 'Finish the puzzle before sharing your result.');
  if (result.commented)
    return fail(400, 'You have already shared this result.');
  if (textInput !== undefined && typeof textInput !== 'string')
    return fail(400, 'Your comment must be text.');
  const text = typeof textInput === 'string' ? textInput : '';
  if (text.length > COMMENT_MAX_LENGTH)
    return fail(
      400,
      `Keep your comment to ${COMMENT_MAX_LENGTH} characters or fewer.`
    );

  const lockKey = `${key}:comment-lock`;
  if (!(await claim(kv, lockKey)))
    return fail(409, 'Your comment is already being posted.');

  let comment: { permalink?: string | undefined };
  try {
    comment = await post(
      buildComment(text, {
        ...result,
        number,
        settings: cleanSettings(result.settings),
      }),
      text.trim() === ''
    );
  } catch (error) {
    // Reddit refused (no comment permission, rate limit, locked post, outage).
    // Free the lock so the player can try again, and say so plainly.
    await kv.del(lockKey);
    console.error(`Comment for puzzle ${puzzle} failed:`, error);
    return fail(502, COMMENT_FAILED_MESSAGE);
  }
  await rewriteJson(kv, key, { ...result, commented: true }, PUZZLE_DATA_TTL);
  return ok({
    url: comment.permalink
      ? `https://www.reddit.com${comment.permalink}`
      : null,
  });
};

// ---------- Zen ----------

export const startZen = async (
  kv: Kv,
  userId: string,
  today: number,
  seed: string,
  settingsInput: unknown
): Promise<ZenStartResponse> => {
  const run: ZenRun = {
    seed,
    settings: cleanSettings(settingsInput),
    index: 0,
    score: 0,
    lives: ZEN_LIVES,
  };
  await writeJson(kv, keys.zenRun(userId), run, ZEN_RUN_TTL);
  const stats = await getStats(kv, userId, today);
  return {
    seed: run.seed,
    lives: run.lives,
    score: 0,
    index: 0,
    best: stats.zenBest,
  };
};

export const zenPhrase = async (
  kv: Kv,
  userId: string,
  index: unknown,
  playedInput: unknown
): Promise<Outcome<ZenPhraseResponse>> => {
  const run = await readJson(kv, keys.zenRun(userId), isZenRun);
  if (!run) return fail(400, 'Start a new Zen run.');
  if (index !== run.index)
    return fail(400, 'That phrase is out of order. Start a new Zen run.');

  const melody = zenMelody(run.seed, run.index);
  const played = readPlayed(playedInput, melody.notes.length);
  if (!played) return fail(400, `Play exactly ${melody.notes.length} notes.`);

  // Each phrase is marked once, even if it's sent twice.
  if (!(await claim(kv, `${keys.zenRun(userId)}:${run.seed}:${run.index}`)))
    return fail(409, 'That phrase was already marked.');

  const grade = gradeAttempt(
    melody.notes.map((n) => n.midi),
    played
  );
  const points = pointsFor(
    grade.fraction,
    multiplier(cleanSettings(run.settings))
  );
  const step = advanceZen(run, grade.accuracy, points);
  const next: ZenRun = {
    ...run,
    index: step.index,
    score: step.score,
    lives: step.lives,
  };
  // Only the best run is kept: the score is saved whenever it beats the best so far.
  const { best, newBest } = await recordZen(kv, userId, next.score);
  if (step.gameOver) await kv.del(keys.zenRun(userId));
  else await writeJson(kv, keys.zenRun(userId), next, ZEN_RUN_TTL);

  return ok({
    marks: grade.marks,
    accuracy: grade.accuracy,
    points,
    score: next.score,
    lives: next.lives,
    lostLife: step.lostLife,
    gameOver: step.gameOver,
    nextIndex: next.index,
    best,
    newBest,
  });
};
