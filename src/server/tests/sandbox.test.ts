import assert from 'node:assert/strict';
import { test } from 'node:test';
import { currentPuzzle, nextPuzzle } from '../core/sandbox.ts';
import { createFakeKv } from './fakeKv.ts';

void test('sandbox starts on puzzle 1 and each new puzzle moves it on by one', async () => {
  const kv = createFakeKv();
  assert.equal(await currentPuzzle(kv), 1);
  assert.equal(await nextPuzzle(kv), 2);
  assert.equal(await currentPuzzle(kv), 2);
  assert.equal(await nextPuzzle(kv), 3);
  assert.equal(await currentPuzzle(kv), 3);
});
