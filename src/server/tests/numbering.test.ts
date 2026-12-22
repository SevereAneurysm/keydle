// Per-community numbering: each subreddit's first puzzle is Keydle #1,
// and moderators can restart at #1 without mixing up old and new data.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { displayNumber, puzzleNumber } from '../../shared/daily.ts';
import { DEFAULT_SETTINGS } from '../../shared/game.ts';
import {
  commentOnResult,
  dailyState,
  readyDaily,
  startDaily,
  submitDaily,
  listenDaily,
  type DailyCtx,
  type Outcome,
} from '../core/play.ts';
import {
  ensureDailyPost,
  puzzleForPost,
  type PostDeps,
} from '../core/posts.ts';
import { getFirstPuzzle, keys, setFirstPuzzle } from '../core/store.ts';
import { createFakeKv, type FakeKv } from './fakeKv.ts';

const TODAY = puzzleNumber();
const USER = 't2_carol';

const value = <T>(outcome: Outcome<T>): T => {
  if (!outcome.ok) assert.fail(`${outcome.status}: ${outcome.message}`);
  return outcome.value;
};

const recordingDeps = (kv: FakeKv) => {
  const titles: string[] = [];
  const deps: PostDeps = {
    kv,
    subredditName: 'keydle',
    submitPost: async ({ puzzle, title }) => {
      titles.push(title);
      const n = titles.length;
      return {
        id: `t3_p${puzzle}_${n}`,
        permalink: `/r/keydle/comments/p${puzzle}_${n}/`,
      };
    },
  };
  return { deps, titles };
};

void test('numbering: a new community starts at Keydle #1 on its first day', async () => {
  const kv = createFakeKv();
  const { deps, titles } = recordingDeps(kv);
  await ensureDailyPost(deps, TODAY);
  assert.match(titles[0] ?? '', /^Keydle #1: /);
  assert.equal(await getFirstPuzzle(kv, TODAY + 5), TODAY);
  // Five days later it's #6, and the post says so.
  await ensureDailyPost(deps, TODAY + 5);
  assert.match(titles[1] ?? '', /^Keydle #6: /);
});

void test('numbering: requests at once agree on the first puzzle', async () => {
  const kv = createFakeKv();
  const firsts = await Promise.all([
    getFirstPuzzle(kv, TODAY),
    getFirstPuzzle(kv, TODAY + 1),
    getFirstPuzzle(kv, TODAY + 2),
  ]);
  assert.equal(new Set(firsts).size, 1);
});

void test('numbering: restarting reposts today as #1 and keeps the old post working', async () => {
  const kv = createFakeKv();
  const { deps, titles } = recordingDeps(kv);
  await setFirstPuzzle(kv, TODAY - 6);
  const old = await ensureDailyPost(deps, TODAY);
  assert.match(titles[0] ?? '', /^Keydle #7: /);

  // A player started on the old post before the restart.
  const ctx: DailyCtx = { userId: USER, puzzle: TODAY, today: TODAY };
  value(await startDaily(kv, ctx, DEFAULT_SETTINGS));
  value(await listenDaily(kv, ctx));

  await setFirstPuzzle(kv, TODAY);
  const fresh = await ensureDailyPost(deps, TODAY, true, true);
  assert.ok(old && fresh && old.postId !== fresh.postId);
  assert.match(titles[1] ?? '', /^Keydle #1: /);
  assert.equal(await kv.get(keys.dayPost(TODAY)), fresh.postId);

  // Both posts are the same puzzle, and the attempt carries on.
  assert.equal(await puzzleForPost(kv, old.postId, undefined, TODAY), TODAY);
  assert.equal(await puzzleForPost(kv, fresh.postId, undefined, TODAY), TODAY);
  assert.equal((await dailyState(kv, TODAY, TODAY, USER)).status, 'listening');
  assert.equal(displayNumber(TODAY, await getFirstPuzzle(kv, TODAY)), 1);
});

void test('numbering: the results comment uses the community number', async () => {
  const kv = createFakeKv();
  const ctx: DailyCtx = { userId: USER, puzzle: TODAY, today: TODAY };
  value(await startDaily(kv, ctx, DEFAULT_SETTINGS));
  value(await listenDaily(kv, ctx));
  const playing = value(await readyDaily(kv, ctx));
  if (playing.status !== 'playing') assert.fail(playing.status);
  value(
    await submitDaily(
      kv,
      ctx,
      playing.melody.notes.map((n) => n.midi)
    )
  );
  const posted: string[] = [];
  value(
    await commentOnResult(
      kv,
      USER,
      TODAY,
      '',
      async (text) => {
        posted.push(text);
        return {};
      },
      1
    )
  );
  assert.match(posted[0] ?? '', /^\^\(Keydle #1 \|/);
});
