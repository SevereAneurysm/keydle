ALL DONE

# Keydle v1 launch-readiness — progress

Branch: `keydle-v1-polish` (from `keydle-v1` @ b31ad2e). Target PR: `keydle-v1-polish` → `main`.

## Steps

- [x] 1. Baseline: install, run all five checks, fix failures
- [x] 2. Read the whole codebase, compare with the spec, fix real mismatches and bugs
- [x] 3. Unit tests for shared logic (scoring table, marks/E, multiplier cap, melody rules, puzzle number, streaks, Zen)
- [x] 4. Server robustness (one attempt, press ordering, settings lock, idempotent hooks, server-side scoring, comment length, 30-day TTLs)
- [x] 5. Compliance (user-data wipe, runAs USER, README, no trademarks/Snoo)
- [x] 6. Small, safe polish (320px, visible focus, reduced motion)
- [x] 7. Update AGENTS.md commands and stack

## Log

### 2026-12-17 (run 1)
- Created branch and this file.
- Step 1: `npm ci`, `test:types`, `lint`, `test:unit` (16 tests), `build` all pass with no changes needed.
- Environment note: the cloud session has Node 22.23.5 and could not install Node 24.18.0
  (nodejs.org is blocked by the network allowlist). Checks were run on Node 22; `--experimental-strip-types`
  works there. CI (`.github/workflows/ci.yaml`) should be relied on for the Node 24 run.
- Step 2 fixes (bugs, not design):
  - Streak went backwards (and reset) if yesterday's attempt was finished after today's puzzle. Moved rules to
    `src/shared/streak.ts`; a late finish of an older puzzle now leaves the streak alone.
  - `ensureDailyPost` could create two posts for one day if two callers raced around the lock release;
    it now re-checks after claiming the lock.
  - `/daily/press` let the saved list grow past 8; now capped at the melody length.
  - Double submit returned an error; it now returns the first submit's result (409 only while marking).
  - Comments over 500 chars are now rejected (400) instead of silently cut; a lock stops a double tap or
    second tab posting two runAs USER comments.
  - A failed `getUserById` call made the whole leaderboard fail; it now skips that row and never wipes the user.
  - A Zen phrase sent twice could be scored twice; now locked per run + phrase.
  - Client sent presses fire-and-forget, so they could arrive out of order and be dropped; now queued.
  - Multiplier capped explicitly with `MAX_MULTIPLIER` (it already maxed at 2.0x by construction).
- Step 3: `src/server/tests/rules.test.ts` (26 tests): spec score table end to end, formula at every E/length/
  multiplier, marks at every key distance, E, all 16 switch combos, melody range/bars/tonic/key/raised 7th/
  chord/70-30 split/determinism, 00:00 UTC rollover incl. time zones, streaks, Zen growth and lives.
  Extracted `advanceZen` into `src/shared/game.ts` to make Zen lives testable.
- Flagged, not changed (design): the guide note only applies in ear-only mode (all three aids off), and the
  🎯 tag only appears there. The spec just says "on by default; off adds 🎯". With highlights on the first
  note is lit anyway, so this looks intentional.
- Flagged, not changed: "chord tones on strong beats" and "stepwise" are strong weightings in the generator,
  not hard rules. Tests check every note is in the key and leaps stay within an octave.
- Step 4: moved daily/comment/Zen logic from `routes/api.ts` into `core/play.ts`, and made `store.ts` and
  `posts.ts` take a `Kv` (the Redis slice we use; Devvit's `redis` fits it unchanged). `core/devvit.ts` wires
  the real clients. `tests/fakeKv.ts` is an in-memory Redis with TTLs; `tests/server.test.ts` (31 tests)
  covers double submit, refresh mid-game, two tabs (start, listen, press, submit, comment, Zen phrase),
  press order and cut-off, settings lock, server-side marking, bad input, comment length/once/retry,
  idempotent posting (scheduler + install + upgrade + menu at once = one post), TTLs, and the user wipe.
- Decisions in step 4:
  - Start, listen and press now take short (60 s) per-step locks so two tabs can't double-count.
  - `day:N:post` and `post:<id>:url` now expire after 30 days. `post:<id>` (post -> puzzle number) is kept
    with no expiry so an old post keeps showing its own puzzle if `postData` is ever missing. It holds no
    user data.
  - The in-progress attempt key keeps its 2-day TTL (shorter than 30 days; it's deleted on submit anyway).
  - Marking a result as commented now keeps its original expiry instead of restarting the 30 days.
  - Short lock keys that contain a user ID are not deleted by the wipe; they expire within 60 s.
- Step 5:
  - Wipe: Devvit has no account-deletion trigger, and before this a deleted user was only wiped if they
    showed up in a top-10 leaderboard. Added a `users` sorted set (score = last time we knew the account
    existed) and `sweepUsers` in the hourly job: checks the 50 accounts checked longest ago (not seen for a
    day), wipes any Reddit no longer knows, never wipes on a failed lookup. Tested.
    Note: `getUserById` also returns nothing for suspended accounts, so they are wiped too (same as before).
  - runAs USER: the only `submitComment` call is `/api/daily/comment` with `runAs: 'USER'`, reached only from
    the "Post comment" button after "Share as a comment". `devvit.json` asks only for `SUBMIT_COMMENT`.
    Server enforces one comment per result and the 500-char limit. Nothing about playing depends on it.
  - README: corrected the deleted-account text, mentioned late finishes and Reddit's permission prompt,
    updated dev commands. 987 words in total, so the overview is within 1000.
  - Trademarks: no images in the repo, no Snoo, no Reddit logos or colours. "Reddit" appears only in
    plain descriptive text ("your Reddit account").
- Step 6: checked with Playwright (scratch script, not committed) against the built client with mocked
  `/api` responses: every screen (new, listening, playing, done, comment box, missed, settings, help, Zen,
  stats, splash) at 320px wide has no horizontal overflow. Tabbing shows an amber focus ring on every
  control except the white piano keys, where neighbouring keys hid it; piano keys now draw the ring inside
  the key (`outline-offset: -4px`). Reduced motion now also zeroes animations and smooth scrolling, and the
  comment box scrolls into view without animation. Nothing else visual changed.
- Step 7: AGENTS.md now lists the real commands (`test:types`, `lint`, `test:unit`, `build`), the real
  stack (no tRPC: fetch + shared types), Node 24.18.0, and the `routes/` vs `core/` server layout.
- Final checks: `npm ci`, `test:types`, `lint`, `test:unit` (75 tests), `build` all pass locally (Node 22).
  CI on the PR (Node 24.18.0) passed on earlier pushes of this run.
- PR #9 description rewritten with the summary and the manual checklist.
