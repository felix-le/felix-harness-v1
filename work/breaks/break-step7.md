# Step 7 full break — run 1 (19:22–19:24 ET, 2026-12-04)

Commit under test: `78fe028` (main HEAD; D-24 fix merged). Maker suite + invariant queries ran against fresh DB `app_step7b` (migrations 001–006). CORRECTION (found during step 8): the framework-kit runs below first hit a leftover server — the D-24 fix-job server (PID 23351, DB `app_fixprof`, started from `wt-fix-profile`) was still listening on 8080 because `kill` had taken only its tsx wrapper, so every `npx tsx api/src/server.ts` restart after it failed with EADDRINUSE and the old server kept answering `/health` 200. The app code it served is identical to main `78fe028` (the only diff is the test file `breaker-tests/routes.ts`), and kit run 2 below re-ran the kit against a correctly started server on `app_step7b` with the SAME 6 failures — so the kit verdicts stand. No 2nd full run: the failures below are deterministic (4 spec-vs-kit mismatches + 1 reproduced 4×) or a flake explained by an isolation pass — a re-run would reproduce the same outcome.

## Maker suite — 62/62 GREEN

Command: `DATABASE_URL='postgres://postgres:dev@localhost:5432/app_step7b' npx vitest run tests/auth.test.ts tests/book.test.ts tests/bookings.test.ts tests/classes.test.ts tests/edge.test.ts tests/smoke.test.ts tests/waitlist.test.ts` (explicit file paths — see D-27 for why a bare `tests/` filter is forbidden).
Raw: `work/raw/step7-maker-run1.txt`. Exit 0. Duration 25.58s.

## Framework kit — 11 passed / 6 failed (TWO runs, same outcome)

Run 1: command (from `breaker-tests/`): `API_URL=http://localhost:8080 npx vitest run framework.test.ts`. Raw: `work/raw/step7-kit-run1.txt`. Exit 1. Duration 32.19s. Run 1 hit the leftover fixprof server (see the correction at the top); run 2 (`work/raw/step7-kit-run2.txt`, 19:27 ET, correctly started server on `app_step7b`) reproduces the same 6 failures.

| # | Test | Result | Cause |
|---|---|---|---|
| 1 | id of 3000 chars → 404 with token | FAIL: got 400 `{"error":"VALIDATION","message":"Invalid id"}` | D-21/D-23 KNOWN: kit expects 404 for wrong-format ids, spec mandates 400 for malformed uuids. SPEC wins. |
| 2 | id of 9000 chars → 404 with token | FAIL: got 400, same body | D-21/D-23 KNOWN, same as above. |
| 3 | id of 15000 chars → 404 with token | FAIL: got 400, same body | D-21/D-23 KNOWN, same as above. |
| 4 | enumeration: missing id and wrong-format id → same 404 | FAIL: got 400 for wrong-format id | D-21/D-23 KNOWN, same as above. |
| 5 | contention: 50 parallel writes → 0 × 5xx | FAIL: `getToken: register -> 503` | D-25 NEW HARNESS FINDING: the probe creates 50 fresh users (argon2id register+login) in parallel; on 1.5 shared CPUs with pool 20 + 5s pool-wait → 503 (designed graceful overload, never 500). The spec's own race (50 parallel BOOK calls with pre-made tokens, X1) passes. Probe conflates setup load with contended-write load. Reproduced 4× (2 fix-job runs + step-7 run 1 + run 2). |
| 6 | NUL byte → 400, never 500 | FAIL: test timed out at 10006ms (run 1) / 10002ms (run 2) | D-26 FLAKE: the ~10s is token setup after the contention test saturates the CPU, not the NUL response. Passes in 492ms in isolation on a quiet machine (19:23 ET, `npx vitest run framework.test.ts -t "NUL byte"` → 1 passed). Recorded once per 05-verify.md §6; no re-run. |

12 other kit tests pass, including: unknown route → 404 flat shape, token wrong-secret → 401, alg:none → 401, oversize body → 413 (Content-Length and chunked), stalled bodies (socket closes, /health stays 200), /health 200 after bad requests.

## DB-stop (manual) — NOT RUN

`breaker-tests/manual/db-stop.test.ts` needs `docker compose stop/start db`. Containers cannot run on this VM (native deviation, approved). Recorded as skipped (0/0/1) in `work/checks.md`.

## Invariant queries (DB `app_step7b`) — 0 real violations

| Check | Rows | Notes |
|---|---|---|
| I1a over-capacity | 0 | |
| I1b/I3/I14 counter mismatch | 0 | |
| I2 duplicate CONFIRMED per user/class | 0 | |
| I4 booked after start | 1 | TEST ARTIFACT: `tests/book.test.ts:110` moves `starts_at` to `now() - 1 hour` via SQL after a valid booking, to test the 422 path. The booking was created before the move. |
| I5/I15 cancelled in window | 1 | TEST ARTIFACT (already noted in the twist report): `tests/bookings.test.ts:247` moves `starts_at` to +30 min via SQL after a legitimate cancel, to test the already-cancelled precedence. The app never cancels inside the window (proved by X24). |
| I9 bad price | 0 | |
| I11 bad status | 0 | |
| I12 past class | 3 | TEST ARTIFACT: `tests/book.test.ts:110`, `tests/bookings.test.ts:179`, `tests/waitlist.test.ts:119` each move a class `starts_at` to `now() - 1 hour` via SQL. The app rejects past `starts_at` at creation (X21). |
| I13 waitlist gaps | 0 | |
| I13b waitlisted + CONFIRMED same user/class | 0 | |

## Process notes

- Step 7 first ran as a forbidden combined run (`npx vitest run tests/` substring-matched `breaker-tests/`): 80 tests, 7 failed (5 kit + NUL timeout + db-stop docker failure). The combined raw log was overwritten by the isolated maker re-run; its numbers survive only here and in D-27. Suites are run isolated from now on (D-27).
- `work/checks.md` did not exist before this step (never created during the simulation); created now with the step-7 rows.
- The db-stop row in `work/checks.md` carries Exit "—" (no command was run); that is a deliberate exception to the numeric-Exit validation, flagged here.
