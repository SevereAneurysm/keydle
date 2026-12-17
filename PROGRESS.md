# Keydle v1 launch-readiness — progress

Branch: `keydle-v1-polish` (from `keydle-v1` @ b31ad2e). Target PR: `keydle-v1-polish` → `main`.

## Steps

- [x] 1. Baseline: install, run all five checks, fix failures
- [ ] 2. Read the whole codebase, compare with the spec, fix real mismatches and bugs
- [ ] 3. Unit tests for shared logic (scoring table, marks/E, multiplier cap, melody rules, puzzle number, streaks, Zen)
- [ ] 4. Server robustness (one attempt, press ordering, settings lock, idempotent hooks, server-side scoring, comment length, 30-day TTLs)
- [ ] 5. Compliance (user-data wipe, runAs USER, README, no trademarks/Snoo)
- [ ] 6. Small, safe polish (320px, visible focus, reduced motion)
- [ ] 7. Update AGENTS.md commands and stack

## Log

### 2026-12-17 (run 1)
- Created branch and this file.
- Step 1: `npm ci`, `test:types`, `lint`, `test:unit` (16 tests), `build` all pass with no changes needed.
- Environment note: the cloud session has Node 22.23.5 and could not install Node 24.18.0
  (nodejs.org is blocked by the network allowlist). Checks were run on Node 22; `--experimental-strip-types`
  works there. CI (`.github/workflows/ci.yaml`) should be relied on for the Node 24 run.
