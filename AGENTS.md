You are writing a Devvit web application that will be executed on Reddit.com.

## Tech Stack

- **Frontend**: React 19, Tailwind CSS 4, Vite, Tone.js (audio), tonal (note spelling)
- **Backend**: Devvit Web serverless environment, Hono, Redis via `@devvit/web/server`
- **Communication**: plain `fetch` to JSON endpoints under `/api` (see `src/client/lib/api.ts`); request and response types live in `src/shared/api.ts`
- **Tooling**: Node 24.18.0 (see `.nvmrc`), TypeScript, ESLint, Prettier, Node's built-in test runner

## Layout & Architecture

- `/src/server`: **Backend Code**. This runs in a secure, serverless environment.
  - `index.ts`: Main server entry point (Hono app).
  - `routes/`: thin Hono routes. `api.ts` (game API), `menu.ts`, `scheduler.ts`, `triggers.ts` (each mapped in `devvit.json`).
  - `core/`: the logic. `play.ts` (daily, comment, Zen), `store.ts` (every Redis key and user data), `posts.ts` (daily posts, pinning, the scores comment), `launch.ts` (preview or live data), `kv.ts` (the Redis type), `devvit.ts` (wires the real `redis`/`reddit`/`settings`/`context`).
  - Core code takes a `Kv` (or other dependencies) as an argument instead of importing `redis` or `reddit`, so it can be unit-tested. Only routes and `core/devvit.ts` import from `@devvit/web/server`.
  - Players and scores are shared by every subreddit: use `stores` from `core/devvit.ts` (built on `redis.global`), picked with `storeFor`. Plain `redis` belongs to one subreddit and only holds its posts. Mixing them up splits or leaks scores.
  - Before the `launchDate` setting, all shared data goes under `preview:`. After launch, `npm run dev` on the real app touches real scores, so test on the `sandbox` branch.
  - Score-only comments must reply to the pinned scores comment, and joining or commenting must stay optional and separate (Devvit review rules).
  - `tests/`: unit tests. `fakeKv.ts` is an in-memory Redis for server tests.
- `/src/client`: **Frontend Code**. This is executed inside of an iFrame on reddit.com
  - To add an entrypoint, create a HTML file and add to the mapping inside of `devvit.json`
  - Entrypoints:
    - `game.html`: The main React entry point (Expanded View).
    - `splash.html`: The initial React entry point (Inline View). This will be shown in the reddit.com feed. Please keep it fast and keep heavy dependencies inside of `game.html`
- `/src/shared`: **Shared Code**. Code to share between the client and server: game rules and scoring (`game.ts`), melodies (`melody.ts`), puzzle dates (`daily.ts`), streaks (`streak.ts`). Keep it pure (no Devvit or browser imports).

## Frontend

### Rules

- Instead of `window.location` or `window.assign`, use `navigateTo` from `@devvit/web/client`

### Limitations

- `window.alert`: Use `showToast` or `showForm` from `@devvit/web/client`
- File downloads: Use clipboard API with `showToast` to confirm
- Geolocation, camera, microphone, and notifications web APIs: No alternatives
- Inline script tags inside of `html` files: Use a script tag and separate js/ts file

## Commands

Run all five before every push:

- `npm ci`: Install dependencies
- `npm run test:types`: Check TypeScript types (`tsc --build`)
- `npm run lint`: Run ESLint
- `npm run test:unit`: Run every `src/**/*.test.ts` with Node's test runner
- `npm run build`: Build client and server with Vite

To run one test file: `node --experimental-strip-types --no-warnings=ExperimentalWarning --test src/server/tests/rules.test.ts`.
`npm run dev` playtests on r/keydle_dev. `deploy`, `launch` and `login` touch Reddit; only a human should run them.

## Code Style

- Prefer type aliases over interfaces when writing typescript
- Prefer named exports over default exports
- Never cast typescript types
- Format with Prettier (`npm run prettier`)
- Import with explicit `.ts` extensions in server, shared and test code (the test runner needs them)

## Global Rules

- You may find code that references blocks or `@devvit/public-api` while building a feature. Do NOT use this code as this project is configured to use Devvit web only.
- Whenever you add an endpoint for a new menu item action, ensure that you've added the corresponding mapping to `devvit.json` so that it is properly registered

Docs: https://developers.reddit.com/docs/llms.txt.
