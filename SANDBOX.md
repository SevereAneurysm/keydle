# Keydle sandbox (this branch only)

This branch, `sandbox`, is a private test copy of Keydle. It's a separate Reddit app called **keydle-sandbox**, installed on r/keydle_dev next to the real app. It has its own data, so nothing you do here touches the real Keydle's scores or leaderboards.

What's different from `main`:

- **No daily posts.** Instead, the subreddit menu (moderators only) has **Sandbox: new Keydle**. Each tap makes a brand-new puzzle and opens its post. Tap it as often as you like.
- **"Today" is the newest sandbox puzzle**, not the date. Making a new one acts like midnight UTC: the previous puzzle can still be finished if you'd started it, older ones show as missed, and playing every puzzle in a row builds a streak.
- Posts are titled `Keydle sandbox #N`, and the game calls each puzzle by that same number. The date under the puzzle and the "next Keydle" countdown still follow the real clock, so ignore them here.
- No **Restart at Keydle #1** menu item (the sandbox counts with its own counter), and `src/server/tests/numbering.test.ts` is left out because it tests the real app's post titles.
- `npm run launch` is blocked, so the sandbox can't be submitted for review by accident.

Everything else (game, look, scoring, comments, Zen) is the same code as `main`.

Changed files: `devvit.json`, `package.json`, `package-lock.json` (name), `src/server/core/sandbox.ts` (new), `src/server/routes/api.ts`, `menu.ts`, `triggers.ts`, `src/server/core/posts.ts` (title), `src/server/tests/sandbox.test.ts` (new), this file.

## Getting updates from main

In GitHub Desktop, with `sandbox` as the current branch: **Branch → Merge into current branch… → main → Create a merge commit**, then **Push origin**. Never merge the other way (sandbox into main).

If it reports a conflict, it's almost always in `devvit.json` or `package.json`: keep the sandbox's `name` (`keydle-sandbox`) and menu item, take main's version of everything else. If a change on main touches how puzzles are numbered or titled, ask for a sandbox PR instead of resolving it by hand.
