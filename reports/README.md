# reports/ — handover index

COPIES of all reports from the Antler x Medina harness v2.0.0 test run (felix-harness-v1). Originals stay where they are in the repo; these are copies for Felix to feed to an AI to read and reverse-engineer/upgrade the old harness version. Every number below links to its real data: source file + commit SHA + exact test/log evidence. Repo: https://github.com/felix-le/felix-harness-v1, branch `main`. All reports are in English (user order 18:37 ET 2026-12-04).

## Contents

| File | What it is | Original |
|---|---|---|
| `FINAL-REPORT.md` | Final report: verdict, what passed/failed, harness errors vs simulation-only errors, job runtimes (§6) | `docs/FINAL-REPORT.md` |
| `gate-G1.md` | Gate G1: PASS, 1 challenge, 0 escalations | `work/gates/gate-G1.md` |
| `gate-G2.md` | Gate G2: PASS, 0 escalations | `work/gates/gate-G2.md` |
| `gate-G3.md` | Gate G3 (added after the gate is written) | `work/gates/gate-G3.md` |
| `STATUS.md` | Run status (step, gate, last green commit) | `work/STATUS.md` |
| `plan.md` | Planner plan: cards C1–C4, jobs J1–J7 | `work/plan.md` |
| `DECISIONS.md` | All decision rows D-A1…D-31 (incl. harness findings D-21…D-31) | `docs/DECISIONS.md` |
| `CONTRACT.md` | API contract: 13 endpoints, flat error shape, rule orders | `docs/CONTRACT.md` |
| `CAPACITY.md` | Capacity assumptions + measured §4 (load numbers) | `docs/CAPACITY.md` |
| `METRICS.md` | Run metrics: time per step/job, cost (n/a in simulation) | `docs/METRICS.md` |
| `TWIST-LOG.md` | Twist log (waitlist + 60-min cancel window) | `docs/TWIST-LOG.md` |
| `preflight.md` | Preflight log 17:18 ET: READY (native-run deviation) | `work/logs/20261204-1718_preflight.md` |
| `doc-review-J7.md` | Doc review J7: PASS with finding F1 (real spec defect) | `work/reviews/doc-review-J7.md` |
| `doc-review-step8.md` | Doc review step 8: PASS (round 2), 7 findings round 1 | `work/reviews/doc-review-step8.md` |
| `break-step7.md` | Step 7 full-break record | `work/breaks/break-step7.md` |
| `session-log.md` | Full dialogue: Felix verbatim, Claude 1-line summary per turn | `chat-logs/all-dialogue.md` |
| `session-index.md` | Session index (2 sessions) | `chat-logs/session-index.md` |
| `domain-contract-decisions.md` | Domain pack: contract decisions D1–D16 | `work/domain/contract-decisions.md` |
| `domain-invariants.md` | Domain pack: invariants I1–I15 | `work/domain/invariants.md` |
| `domain-attack-cases.md` | Domain pack: attack cases X1–X27 | `work/domain/attack-cases.md` |
| `additional.md` | Contingency plans: per-step remaining time, `/speedup`, `/stop-to-submit` | (written for this folder; user order 19:14 ET) |

## Numbers — every claim traced to its data

### Test counts

| Number | Source file | Commit | Exact evidence |
|---|---|---|---|
| Maker suite **62/62 green** (G3-pre) | `work/raw/g3pre-maker.txt` | `ab84ba0` | `npx vitest run` on the maker test files, DB `app_g3pre` |
| Maker suite 62/62 green (final re-run on the submit head) | `work/raw/g3-final-maker.txt` | `88016bc` | `DATABASE_URL='postgres://postgres:dev@localhost:5432/app_g3final' npx vitest run tests/auth.test.ts tests/book.test.ts tests/bookings.test.ts tests/classes.test.ts tests/edge.test.ts tests/smoke.test.ts tests/waitlist.test.ts` → `Test Files 7 passed (7) / Tests 62 passed (62)`; invariants on `app_g3final` 0 real violations |
| Load suite **5/5 green** | `work/raw/g3-load.txt` + `work/raw/g3-load-argon2.txt` | `b7a449e` (load tests added after this commit; see note) | `cd breaker-tests && API_URL=http://localhost:8080 npx vitest run load --testTimeout=180000`, DB `app_load` |
| Base spec close **46/46 green** | `work/logs/20261204-1719_2.0.0_s1.md` (Fix F1 section) | `60c74a8` | full suite after the `cancelled_at` fix |
| J5 **37/37**, J6 **45/45** | s1 log (J5, J6 sections) | `1a1d9b2`, `e06f3f5` | full suite after each merge |
| Framework kit **11 passed / 6 failed** (17 tests) | `work/raw/step7-kit-run1.txt`, `step7-kit-run2.txt` | `78fe028` (D-24 fix) | step 7, DB `app_step7b`, port 8080 |

Note: the load-test file `breaker-tests/load/capacity.test.ts` was written at G3 (no load/ directory existed before); it is committed with the close-out work, after `b7a449e`.

### Load measurements (G3, `docs/CAPACITY.md` §4)

| Number | Source file | Exact evidence |
|---|---|---|
| Sustained 20 RPS × 60 s: p50 4.1 ms, **p95 6.9 ms**, max 24.0 ms, 0×5xx, send-lag p95 0.8 ms | `work/raw/g3-load.txt` | `[sustained] count=1200 ok=1200 p50=4.1ms p95=6.9ms max=24.0ms 4xx=0 5xx=0 network=0 sendLagP95=0.8ms` |
| Spike 50 RPS × 10 s: p50 3.2 ms, **p95 5.5 ms**, max 12.8 ms, 0×5xx, send-lag p95 0.5 ms | `work/raw/g3-load.txt` | `[spike] count=500 ok=500 p50=3.2ms p95=5.5ms max=12.8ms 4xx=0 5xx=0 network=0 sendLagP95=0.5ms` |
| Race: **1×201 + 49×409**, drain 269 ms, h = 5.39 ms/write, `confirmed_count` 1, 0×5xx | `work/raw/g3-load.txt` | `[race] statuses=[[409,49],[201,1]] drainMs=269 h=5.39ms confirmed_count=1 5xx=0` |
| Argon2 register **4.9 hashes/s** (100/100, p95 20.1 s); login **4.7 hashes/s** (83/100, 17×503) | `work/raw/g3-load.txt` | `[argon2] register ok=100/100 503=0 4.9 hashes/s p95=20101ms \| login ok=83 4.7 hashes/s p95=17156ms` |
| Argon2 re-run: register **5.0 hashes/s** (100/100, p95 19.2 s); login **5.0 hashes/s** (82/100, 18×503) | `work/raw/g3-load-argon2.txt` | `[argon2] register ok=100/100 503=0 5.0 hashes/s p95=19192ms \| login ok=82 statuses=[[200,82],[503,18]] 5.0 hashes/s p95=15991ms` |
| Largest response body **4,858 bytes** | `work/raw/g3-load.txt` | `[body] largest response body seen: 4858 bytes` |
| DB after one load run: 151 users + 1,021 classes + 1 booking + 0 waitlist = **1,173 rows**; 8,051,735 → 8,403,991 bytes (**+352,256**) | psql on `app_load` (recorded in `docs/CAPACITY.md` §4) | `before: users=0 classes=0 bookings=0 waitlist=0 size=8051735 bytes` → `after: users=151 classes=1021 bookings=1 waitlist=0 size=8403991 bytes` |
| Invariants after the load run: I1, I1b, I2, I3, I5/I15, I9, I11, I12, I13 — **0 violations** | psql on `app_load` (recorded in `docs/CAPACITY.md` §4) | each check query returned 0 |

### Gates

| Gate | Verdict | Source |
|---|---|---|
| G1 | PASS, 1 challenge, 0 escalations | `work/gates/gate-G1.md` (commit `9837147`) |
| G2 | PASS, 0 escalations | `work/gates/gate-G2.md` (commit `25e886b`) |
| G3 | SUBMIT (with the layout exceptions D-29/D-30/D-32/D-33 documented) | `work/gates/gate-G3.md` (tag `submission`) |

### Kit failures (step 7 — all harness-side, none is an app defect)

| Failure | Count | Source |
|---|---|---|
| Malformed uuid → kit expects 404, app returns 400 (spec mandates 400) | 4 tests | `docs/DECISIONS.md` D-21/D-23; `work/raw/step7-kit-run1.txt` |
| Contention probe 503s on pool-wait during token setup | 1 test | `docs/DECISIONS.md` D-25; `work/raw/step7-kit-run2.txt` |
| NUL-byte test timeout flake (passes in 492 ms in isolation) | 1 test | `docs/DECISIONS.md` D-26; `work/raw/step7-kit-run1.txt` |

### Real defects found and fixed

| Defect | Fix commit | Source |
|---|---|---|
| F1: `cancelled_at` missing (spec §2/§4.8) | `60c74a8` (migration 005) | `work/reviews/doc-review-J7.md` |
| X15: `text/plain` body → 400 instead of 415 | `e06f3f5` | s1 log J6 section; `tests/edge.test.ts` |
| D-24: duplicate `PROFILE` in `breaker-tests/routes.ts` — kit never ran | `78fe028` | `docs/DECISIONS.md` D-24 |
| D-28: docs said `201 {booking}`, app returns the booking flat | `0a55d37` (docs only) | `work/reviews/doc-review-step8.md` |

### Job runtimes (actual, ET)

From `docs/FINAL-REPORT.md` §6 (sources: s1 log, `docs/TIMELINE.md`, `docs/METRICS.md`, `git log`):

| Job | Start ET | End ET | Minutes |
|---|---|---|---|
| Preflight | 17:17 | 17:18 | 1 |
| G1 design gate | 17:21 | 17:28 | 7 |
| J1 scaffold (T1) | 17:29 | 17:34 | 5 |
| J2 auth (T1) | 17:34 | 17:38 | 4 |
| J3 classes (T1) | 17:38 | 17:41 | 3 |
| J4 book (T1) | 17:48 | 17:52 | 4 |
| J5 bookings (T1) | 17:56 | 18:00 | 4 |
| J6 framework/edge (T1) | 18:09 | 18:15 | 6 |
| J7 openapi + docs (T2) | 18:24 | 18:35 | 11 |
| Fix F1 cancelled_at | 18:35 | 18:40 | 5 |
| G2 twist gate (delta + review + gate) | 18:56 | 19:03 | 7 |
| TW1 waitlist (T1) | 19:03 | 19:08 | 5 |
| TW2 cancel window + promotion (T1) | 19:08 | 19:14 | 6 |
| Twist records | 19:14 | 19:16 | 2 |
| Fix D-24 PROFILE dup | 19:19 | 19:20 | 1 |
| Step 7 full break | 19:22 | 19:24 | 2 |
| Step 8 docs | 19:28 | 19:42 | 14 |
| G3 submit gate | 19:44 | 20:02 | 18 |

Total job time (including G3): 105 minutes. Total wall clock 17:17 → ~20:10 ET is ≈ 173 minutes; the difference is gaps between jobs (status reports to Felix, his replies and questions, waiting).

## Known limitations of this run (so the AI reading this does not mistake them for harness defects)

- **Simulation only:** Docker containers cannot run on this VM (native run approved by Felix); no real Claude Code ran (agents role-played); `manual/db-stop.test.ts` and `docker compose up` / clean-clone checks were never run here.
- **Layout check `--phase submit` fails on 4 root causes:** `tools/gen-openapi.ts` not in the TARGET-TREE allow-list (D-29), this `reports/` folder not in the root allow-list (D-30), `docs/FINAL-REPORT.md` not in the docs allow-list (D-32), and the `chat-logs/**/*.jsonl` group missing (D-33, simulation-only — no real Claude Code sessions exist on this VM). The `ending.html` + `gate-G3.md` items from the first submit run are resolved (both files now exist). Both stay by design; see `docs/DECISIONS.md` D-29/D-30/D-32/D-33 and `work/gates/gate-G3.md`.
