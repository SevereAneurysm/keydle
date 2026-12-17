// Everything Keydle keeps in Redis, in one place.
//
// What is stored:
// - per user (by Reddit user ID): lifetime points, games played, streaks, best Zen score, settings
// - per puzzle: each player's attempt and result, and that day's leaderboard (deleted after 30 days)
// - leaderboards of user IDs (usernames are looked up live from Reddit and cached for a day)
// - a Zen run in progress (deleted after a day)
// When Reddit says a user no longer exists, all of their data is removed (see forgetUser).

import { randomUUID } from 'node:crypto';
import { redis } from '@devvit/web/server';
import type { DailyResult, UserStats } from '../../shared/api.ts';
import { currentStreak, nextStreak } from '../../shared/streak.ts';
import {
  cleanSettings,
  DEFAULT_SETTINGS,
  type Settings,
} from '../../shared/game.ts';

const DAY_SECONDS = 24 * 60 * 60;
export const PUZZLE_DATA_TTL = 30 * DAY_SECONDS;

export const keys = {
  salt: () => 'salt',
  user: (userId: string) => `user:${userId}`,
  attempt: (puzzle: number, userId: string) =>
    `day:${puzzle}:attempt:${userId}`,
  result: (puzzle: number, userId: string) => `day:${puzzle}:result:${userId}`,
  dayScores: (puzzle: number) => `day:${puzzle}:scores`,
  dayPost: (puzzle: number) => `day:${puzzle}:post`,
  dayPostLock: (puzzle: number) => `day:${puzzle}:post-lock`,
  postPuzzle: (postId: string) => `post:${postId}`,
  postUrl: (postId: string) => `post:${postId}:url`,
  lifetime: () => 'lb:lifetime',
  zenBoard: () => 'lb:zen',
  zenRun: (userId: string) => `zen:${userId}`,
  name: (userId: string) => `name:${userId}`,
};

const expiresIn = (seconds: number): Date =>
  new Date(Date.now() + seconds * 1000);

/** A random secret made once per install, so melodies can't be worked out from the public code. */
export const getSalt = async (): Promise<string> => {
  const existing = await redis.get(keys.salt());
  if (existing) return existing;
  await redis.set(keys.salt(), randomUUID(), { nx: true });
  return (await redis.get(keys.salt())) ?? 'keydle';
};

// ---------- Users ----------

const toInt = (value: string | undefined): number => {
  const n = Number.parseInt(value ?? '', 10);
  return Number.isFinite(n) ? n : 0;
};

export const getStats = async (
  userId: string,
  today: number
): Promise<UserStats> => {
  const data = await redis.hGetAll(keys.user(userId));
  const streak = currentStreak(
    {
      lastDay: toInt(data.lastDay),
      streak: toInt(data.streak),
      bestStreak: toInt(data.bestStreak),
    },
    today
  );
  return {
    points: toInt(data.points),
    played: toInt(data.played),
    streak,
    bestStreak: toInt(data.bestStreak),
    zenBest: toInt(data.zenBest),
  };
};

export const getSettings = async (userId: string): Promise<Settings> => {
  const raw = await redis.hGet(keys.user(userId), 'settings');
  if (!raw) return DEFAULT_SETTINGS;
  try {
    return cleanSettings(JSON.parse(raw));
  } catch {
    return DEFAULT_SETTINGS;
  }
};

export const saveSettings = async (
  userId: string,
  settings: Settings
): Promise<void> => {
  await redis.hSet(keys.user(userId), { settings: JSON.stringify(settings) });
};

/** Records a finished daily: lifetime points, streak, and leaderboards. */
export const recordDaily = async (
  userId: string,
  result: DailyResult
): Promise<void> => {
  const userKey = keys.user(userId);
  const data = await redis.hGetAll(userKey);
  const next = nextStreak(
    {
      lastDay: toInt(data.lastDay),
      streak: toInt(data.streak),
      bestStreak: toInt(data.bestStreak),
    },
    result.puzzle
  );
  await redis.hSet(userKey, {
    lastDay: String(next.lastDay),
    streak: String(next.streak),
    bestStreak: String(next.bestStreak),
  });
  const points = await redis.hIncrBy(userKey, 'points', result.points);
  await redis.hIncrBy(userKey, 'played', 1);
  await redis.zAdd(keys.lifetime(), { member: userId, score: points });
  const dayKey = keys.dayScores(result.puzzle);
  await redis.zAdd(dayKey, { member: userId, score: result.points });
  await redis.expire(dayKey, PUZZLE_DATA_TTL);
};

/** Saves a Zen score if it beats the player's best. Returns the best. */
export const recordZen = async (
  userId: string,
  score: number
): Promise<{ best: number; newBest: boolean }> => {
  const best = toInt(await redis.hGet(keys.user(userId), 'zenBest'));
  if (score <= best) return { best, newBest: false };
  await redis.hSet(keys.user(userId), { zenBest: String(score) });
  await redis.zAdd(keys.zenBoard(), { member: userId, score });
  return { best: score, newBest: true };
};

// ---------- JSON helpers ----------

export const readJson = async <T>(
  key: string,
  check: (value: unknown) => value is T
): Promise<T | undefined> => {
  const raw = await redis.get(key);
  if (!raw) return undefined;
  try {
    const value: unknown = JSON.parse(raw);
    return check(value) ? value : undefined;
  } catch {
    return undefined;
  }
};

export const writeJson = async (
  key: string,
  value: unknown,
  ttlSeconds: number
): Promise<void> => {
  await redis.set(key, JSON.stringify(value), {
    expiration: expiresIn(ttlSeconds),
  });
};

// ---------- Deleted accounts ----------

/** Removes every trace of a user who no longer exists on Reddit. */
export const forgetUser = async (
  userId: string,
  today: number
): Promise<void> => {
  await redis.del(keys.user(userId), keys.zenRun(userId), keys.name(userId));
  await redis.zRem(keys.lifetime(), [userId]);
  await redis.zRem(keys.zenBoard(), [userId]);
  // Per-puzzle data expires after 30 days anyway; remove it now.
  for (let puzzle = today - 30; puzzle <= today; puzzle++) {
    await redis.del(keys.attempt(puzzle, userId), keys.result(puzzle, userId));
    await redis.zRem(keys.dayScores(puzzle), [userId]);
  }
};

export const cacheName = async (
  userId: string,
  username: string
): Promise<void> => {
  await redis.set(keys.name(userId), username, {
    expiration: expiresIn(DAY_SECONDS),
  });
};
