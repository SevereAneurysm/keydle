// Daily posts: one post per puzzle, made by the app account.

import { context, reddit, redis } from '@devvit/web/server';
import { puzzleDateLabel, puzzleNumber } from '../../shared/daily.ts';
import { keys } from './store.ts';

/** Marks a day whose post a moderator deleted, so the hourly check doesn't recreate it. */
const DELETED = 'deleted';

export type DailyPost = { postId: string; url: string; created: boolean };

const urlFor = async (postId: string): Promise<string> =>
  (await redis.get(keys.postUrl(postId))) ??
  `https://www.reddit.com/r/${context.subredditName}/comments/${postId.replace(/^t3_/, '')}/`;

/**
 * Makes sure today's puzzle has a post. Safe to call any number of times.
 * With `force`, a post is made even if a moderator deleted the earlier one.
 */
export const ensureDailyPost = async (
  puzzle: number = puzzleNumber(),
  force = false
): Promise<DailyPost | undefined> => {
  const existing = await redis.get(keys.dayPost(puzzle));
  if (existing && existing !== DELETED) {
    return { postId: existing, url: await urlFor(existing), created: false };
  }
  if (existing === DELETED && !force) return undefined;

  // Only one caller gets to make the post.
  const lockKey = keys.dayPostLock(puzzle);
  const claim = await redis.incrBy(lockKey, 1);
  await redis.expire(lockKey, 120);
  if (claim !== 1) return undefined;

  try {
    // Another caller may have made the post between our first check and our claim.
    const recheck = await redis.get(keys.dayPost(puzzle));
    if (recheck && recheck !== DELETED) {
      return { postId: recheck, url: await urlFor(recheck), created: false };
    }
    if (recheck === DELETED && !force) return undefined;

    const post = await reddit.submitCustomPost({
      subredditName: context.subredditName,
      title: `Keydle #${puzzle}: ${puzzleDateLabel(puzzle)}`,
      entry: 'default',
      postData: { puzzle },
      textFallback: {
        text: `Keydle #${puzzle}. Listen to a short melody, then play it back from memory. Open this post in the Reddit app or on new Reddit to play.`,
      },
    });
    const url = `https://www.reddit.com${post.permalink}`;
    await redis.set(keys.dayPost(puzzle), post.id);
    await redis.set(keys.postPuzzle(post.id), String(puzzle));
    await redis.set(keys.postUrl(post.id), url);
    return { postId: post.id, url, created: true };
  } finally {
    await redis.del(lockKey);
  }
};

/** The puzzle a post belongs to. Posts Keydle didn't make (old test posts) show today's puzzle. */
export const puzzleForPost = async (
  postId: string | undefined
): Promise<number> => {
  const fromData = context.postData?.puzzle;
  if (typeof fromData === 'number' && Number.isInteger(fromData))
    return fromData;
  if (postId) {
    const stored = Number.parseInt(
      (await redis.get(keys.postPuzzle(postId))) ?? '',
      10
    );
    if (Number.isInteger(stored)) return stored;
  }
  return puzzleNumber();
};

export const todayUrl = async (today: number): Promise<string | null> => {
  const postId = await redis.get(keys.dayPost(today));
  return postId && postId !== DELETED ? urlFor(postId) : null;
};

/** Called when a post is deleted, so it is no longer linked as today's puzzle. */
export const forgetPost = async (postId: string): Promise<void> => {
  const puzzle = Number.parseInt(
    (await redis.get(keys.postPuzzle(postId))) ?? '',
    10
  );
  if (
    Number.isInteger(puzzle) &&
    (await redis.get(keys.dayPost(puzzle))) === postId
  ) {
    await redis.set(keys.dayPost(puzzle), DELETED);
  }
  await redis.del(keys.postPuzzle(postId), keys.postUrl(postId));
};
