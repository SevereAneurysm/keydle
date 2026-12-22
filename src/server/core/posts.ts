// Daily posts: one post per puzzle, made by the app account.

import {
  displayNumber,
  puzzleDateLabel,
  puzzleNumber,
} from '../../shared/daily.ts';
import type { Kv } from './kv.ts';
import { getFirstPuzzle, keys, PUZZLE_DATA_TTL } from './store.ts';

/** Marks a day whose post a moderator deleted, so the hourly check doesn't recreate it. */
const DELETED = 'deleted';

export type DailyPost = { postId: string; url: string; created: boolean };

export type PostDeps = {
  kv: Kv;
  subredditName: string;
  /** Makes the Reddit post. Only called when there is no post for the day yet. */
  submitPost: (post: {
    puzzle: number;
    title: string;
    text: string;
  }) => Promise<{ id: string; permalink: string }>;
};

const expiresIn = (seconds: number): Date =>
  new Date(Date.now() + seconds * 1000);

const urlFor = async (
  kv: Kv,
  subredditName: string,
  postId: string
): Promise<string> =>
  (await kv.get(keys.postUrl(postId))) ??
  `https://www.reddit.com/r/${subredditName}/comments/${postId.replace(/^t3_/, '')}/`;

/**
 * Makes sure the puzzle has a post. Safe to call any number of times, from any number
 * of places at once (hourly scheduler, install/upgrade triggers, moderator menu).
 * With `force`, a post is made even if a moderator deleted the earlier one.
 * With `replace`, a new post is made even if one exists (used when restarting at #1,
 * because the old post's title has the old number). The old post still works.
 */
export const ensureDailyPost = async (
  deps: PostDeps,
  puzzle: number = puzzleNumber(),
  force = false,
  replace = false
): Promise<DailyPost | undefined> => {
  const { kv, subredditName } = deps;
  const existingPost = async (): Promise<DailyPost | 'deleted' | undefined> => {
    const id = await kv.get(keys.dayPost(puzzle));
    if (!id) return undefined;
    if (id === DELETED) return 'deleted';
    return {
      postId: id,
      url: await urlFor(kv, subredditName, id),
      created: false,
    };
  };

  const before = replace ? undefined : await existingPost();
  if (before === 'deleted' && !force) return undefined;
  if (before && before !== 'deleted') return before;

  // Only one caller gets to make the post.
  const lockKey = keys.dayPostLock(puzzle);
  const claim = await kv.incrBy(lockKey, 1);
  await kv.expire(lockKey, 120);
  if (claim !== 1) return undefined;

  try {
    // Another caller may have made the post between our first check and our claim.
    const after = replace ? undefined : await existingPost();
    if (after === 'deleted' && !force) return undefined;
    if (after && after !== 'deleted') return after;

    const number = displayNumber(
      puzzle,
      await getFirstPuzzle(kv, puzzleNumber())
    );
    const post = await deps.submitPost({
      puzzle,
      title: `Keydle #${number}: ${puzzleDateLabel(puzzle)}`,
      text: `Keydle #${number}. Listen to a short melody, then play it back from memory. Open this post in the Reddit app or on new Reddit to play.`,
    });
    const url = `https://www.reddit.com${post.permalink}`;
    const expiration = expiresIn(PUZZLE_DATA_TTL);
    await kv.set(keys.dayPost(puzzle), post.id, { expiration });
    await kv.set(keys.postUrl(post.id), url, { expiration });
    // Kept without expiry: old posts must keep showing their own puzzle.
    await kv.set(keys.postPuzzle(post.id), String(puzzle));
    return { postId: post.id, url, created: true };
  } finally {
    await kv.del(lockKey);
  }
};

/** The puzzle a post belongs to. Posts Keydle didn't make (old test posts) show today's puzzle. */
export const puzzleForPost = async (
  kv: Kv,
  postId: string | undefined,
  postData: unknown,
  today: number = puzzleNumber()
): Promise<number> => {
  const fromData =
    typeof postData === 'object' && postData !== null && 'puzzle' in postData
      ? postData.puzzle
      : undefined;
  if (typeof fromData === 'number' && Number.isInteger(fromData))
    return fromData;
  if (postId) {
    const stored = Number.parseInt(
      (await kv.get(keys.postPuzzle(postId))) ?? '',
      10
    );
    if (Number.isInteger(stored)) return stored;
  }
  return today;
};

export const todayUrl = async (
  kv: Kv,
  subredditName: string,
  today: number
): Promise<string | null> => {
  const postId = await kv.get(keys.dayPost(today));
  return postId && postId !== DELETED
    ? urlFor(kv, subredditName, postId)
    : null;
};

/** Called when a post is deleted, so it is no longer linked as today's puzzle. */
export const forgetPost = async (kv: Kv, postId: string): Promise<void> => {
  const puzzle = Number.parseInt(
    (await kv.get(keys.postPuzzle(postId))) ?? '',
    10
  );
  if (
    Number.isInteger(puzzle) &&
    (await kv.get(keys.dayPost(puzzle))) === postId
  ) {
    await kv.set(keys.dayPost(puzzle), DELETED, {
      expiration: expiresIn(PUZZLE_DATA_TTL),
    });
  }
  await kv.del(keys.postPuzzle(postId), keys.postUrl(postId));
};
