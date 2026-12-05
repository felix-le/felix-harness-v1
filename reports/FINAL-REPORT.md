# Final report — Antler x Medina harness v2.0.0 test run (felix-harness-v1)

**Date:** 2026-12-04 (run 17:17–01:00 ET, Fri 2026-12-04) · **Repo:** https://github.com/felix-le/felix-harness-v1 · **Branch:** `main`
**Spec:** FitClass Booking API (`work/spec.md`, sha256 `4d7074e1d3f37449632ffd4e917a4ec8f5c33a35d3b690445ae17cade4f3ef99`) + twist (waitlist + 60-min cancellation window)
**Harness under test:** `felix-le/antler-medina-harness`, branch `harness/layout-v2`, version 2.0.0
**Run mode:** simulation on this Muse VM — agents role-played as Claude Code; native run (local PostgreSQL 16 + Node 24), Docker containers cannot run here (see §5).

## 1. Verdict

**The app is complete and usable. G1 PASS, G2 PASS, G3 SUBMIT.**

- Base spec: 13 endpoints, all green. Twist (waitlist + auto-promotion + 60-min cancellation window): green.
- Maker suite **62/62 green**; load suite **5/5 green** (sustained p95 6.9 ms, spike p95 5.5 ms, race 1×201 + 49×409, argon2 ≈ 5 hashes/s).
- Framework kit: **11 passed / 6 failed** — the 6 failures are 4 known spec-vs-kit conflicts (D-21/D-23, SPEC wins), 1 kit-design flaw (D-25), 1 timing flake (D-26). None is an app defect.
- 3 real app defects were found and fixed during the run (F1 `cancelled_at`, X15 `text/plain` → 415, D-24 is harness-side). 0 open spec defects at submit.
- Layout check `--phase submit` fails on exactly 4 root causes, both harness-template staleness / explicit user orders / simulation-only gaps (D-29 `tools/gen-openapi.ts`, D-30 `reports/`, D-32 `docs/FINAL-REPORT.md`, D-33 jsonl group). They are documented, not hidden, and do not block submission.

## 2. What passed

| Area | Result | Evidence |
|---|---|---|
| G1 (plan + contract + gate) | PASS, 1 challenge, 0 escalations | `work/gates/gate-G1.md` |
| J1 scaffold → J7 openapi + docs | All merged green | commits `f6ab6f4` … `546904e` |
| Maker suite (J1–J7 + fix + twist tests) | **62/62 green** | `work/raw/g3pre-maker.txt` (62/62 on `ab84ba0`); final re-run §6 |
| G2 (twist: waitlist + cancel window) | PASS, 0 escalations | `work/gates/gate-G2.md`; TW1 `47d072f`, TW2 `643d2f8` |
| Waitlist: positions 1,2,3…, compact on delete, auto-promotion on cancel | Green (10 tests) + live smoke | `tests/waitlist.test.ts`; `work/breaks/` smoke notes |
| Cancel window: < 60 min → 409 `CANCELLATION_CLOSED` | Green + live smoke (30 min → 409, 2 h → 200) | `tests/bookings.test.ts` |
| 50-way race on the last seat | Exactly 1×201 + 49×409 `CLASS_FULL`, `confirmed_count` 1, 0×5xx | X1 (`tests/book.test.ts`); G3 load run (drain 269 ms) |
| Sustained load 20 RPS × 60 s | p95 6.9 ms, 0×5xx, send-lag p95 0.8 ms | `docs/CAPACITY.md` §4; `work/raw/g3-load.txt` |
| Spike 50 RPS × 10 s | p95 5.5 ms, 0×5xx, send-lag p95 0.5 ms | `docs/CAPACITY.md` §4; `work/raw/g3-load.txt` |
| Argon2 rate (100 parallel register + login) | 4.7–5.0 hashes/s across three runs (hypothesis ≥ 5: marginal, within noise) | `docs/CAPACITY.md` §4; `work/raw/g3-load.txt`, `g3-load-argon2.txt` |
| Invariants after the load run | I1, I1b, I2, I3, I5/I15, I9, I11, I12, I13 — 0 violations | psql on `app_load` (see §4) |
| Doc review (step 8) | PASS (round 2), 7 findings round 1, 6 applied, 1 declined with reason | `work/reviews/doc-review-step8.md` |
| README walkthrough (real curl) | Health 200, register 201, login token, create class 201, book 201, dup register 409 | `README.md` "Try it in 2 minutes" |
| G3 | SUBMIT (with the 2 layout exceptions documented) | `work/gates/gate-G3.md` |

## 3. What failed — and what it means

| Failure | Count | Meaning |
|---|---|---|
| Framework kit: malformed-uuid cases expect 404, app returns 400 | 4 tests | **Harness error (D-21/D-23).** The spec mandates 400 for malformed uuids; the kit assumes 404. SPEC wins (JUDGE-RULES priority #1). The app is correct. |
| Framework kit: contention probe | 1 test | **Harness error (D-25).** The probe creates 50 fresh tokens (register+login, argon2id) in parallel, so it 503s on pool-wait during *setup*, before any book call runs. It conflates setup load with contended-write load. The spec's own race (50 parallel books, pre-made tokens) passes. |
| Framework kit: NUL-byte test | 1 test (flake) | **Harness error (D-26).** Marginal at the 10 s vitest timeout (passes in 492 ms in isolation); the ~10 s is token setup after the contention test saturates the CPU, not the NUL response. Recorded once, no re-run (05-verify.md §6). |
| `manual/db-stop.test.ts` | not run | **Simulation-only.** Needs Docker to stop the DB container; containers cannot run on this VM. |
| `docker compose up` / clean-clone compose check | not run | **Simulation-only.** Same reason. Compose files ship (J1, scaffold recipe) but were never executed here. |
| Argon2 hypothesis ≥ 5 hashes/s | marginal (4.7–5.0) | **Measurement, not a defect.** The hypothesis was a guess; the VM has 1.5 shared cores. No spec requirement exists for the argon2 rate. |
| Layout `--phase submit` | 47 problems across 4 root causes (D-29 gen-openapi.ts, D-30 `reports/` folder, D-32 `docs/FINAL-REPORT.md`, D-33 jsonl group) | **Harness error + simulation-only (D-29/D-30/D-32/D-33).** The 2 layout items from the step-8 run became 4 root causes at submit; every one is template staleness, an explicit user order, or a missing-Claude-Code artifact — not an app defect. |

No app defect is open at submit.

## 4. Real defects found during the run (all fixed)

| # | Defect | Found by | Fix |
|---|---|---|---|
| F1 | `cancelled_at` missing: spec §2/§4.8 + CONTRACT require it, migration 004 had no column, `bookingRow` omitted it, invariant I5's check SQL referenced a nonexistent column | Doc review (J7) | New migration `005_add_cancelled_at.sql` (004 never edited); `bookingRow` returns `cancelled_at ?? null`; cancel sets `cancelled_at = now()`; tests added. Full suite 46/46 at the time. Commit `60c74a8`. |
| X15 | `text/plain` body → 400 instead of 415 (Fastify 5 parses unknown types as raw string) | J6 edge tests | `addContentTypeParser('*')` + explicit `text/plain` parser (the `'*'` catch-all does **not** cover `text/plain` — Fastify's built-in default wins there). Commit `e06f3f5`. |
| D-28 | CONTRACT/README/TRACEABILITY said `201 {booking}`; the app returns the booking **flat** | Doc review (step 8, finding 3) | Read as the spec §2 entity returned flat (the spec spells wrappers out with inner fields when it wants them). Docs corrected; no code change. |

## 5. Harness errors vs simulation-only errors

This section is the point of the test: which problems belong to the harness (fix them in the harness repo) and which belong only to this simulation (they will not occur on the event machine).

### 5.1 Harness errors (fix in `antler-medina-harness`)

1. **Preflight never runs a container (check 1).** `docker info` version PASSes while no container can start. On this VM the daemon runs only with `--iptables=false --bridge=none`, overlay fails, vfs fails in runc (`setns: operation not permitted`), `--privileged`/`seccomp=unconfined` fail identically, `docker network create` fails. Preflight must add a real run check (`docker run --rm hello-world` or equivalent) — and, after the 19:10 VM service restart wiped the data directory, a **DB re-provision step** (the run state lives in git, the DB does not survive a restart).
2. **Kit assumes 404 for malformed uuids; the spec says 400 (D-21/D-23).** The kit's enumeration, long-id and token cases, and attack case X18, all expect 404 for wrong-format ids. Any spec that mandates 400 (as this one does) fails 4 kit tests through no fault of the app. Fix: the kit should read the expected status for malformed ids from PROFILE/CONTRACT instead of hard-coding 404.
3. **Kit PROFILE forces an auth-required idRoute (D-21).** The kit's token cases need an auth-required id route, so PROFILE's `idRoute` was changed to `/bookings/:id`. A spec whose only id routes are public would break the kit. Fix: let the kit use any id route and skip the token cases when none is auth-required.
4. **Duplicate `PROFILE` in the generated `breaker-tests/routes.ts` (D-24).** The scaffold shipped two top-level `export const PROFILE` declarations (the filled one + a stale `= null`), so the kit files could not even be collected by vitest — the framework kit **never ran on this VM** before the fix, and the J1 "18 failed" line was a collection error, not test failures. Fix: the generator must emit exactly one PROFILE; add a collection smoke check to preflight or to the J1 test-breaker.
5. **Contention probe design (D-25).** The probe calls `getToken()` per parallel write (50 fresh argon2 register+login in parallel). On a small machine this 503s on pool-wait during setup. Fix: pre-create tokens once, then run the contended writes (the spec's own race does exactly this and passes).
6. **NUL-byte test timeout (D-26).** Marginal at the 10 s vitest timeout because token setup runs after the contention test saturates the CPU. Fix: raise the timeout for that test, or run it before the contention test.
7. **Combined-run substring match (D-27).** `npx vitest run tests/` substring-matches `breaker-tests/`, so a bare run also picks up the kit + `manual/db-stop.test.ts` — the forbidden combined run happened once at step 7 (80 tests, 7 failed). Fix: the docs should name the exact commands (`vitest run tests/auth.test.ts …` / run from `breaker-tests/`), or the configs should exclude each other's directories.
8. **TARGET-TREE omits `tools/gen-openapi.ts` (D-29).** The J7 generator tool is not in the tools allow-list, so `check-layout.py --phase step8` fails on it. Fix: one `R tools/gen-openapi.ts` line in the harness repo.
9. **Layout files created too late.** `work/checks.md`, `work/jobs/*.md`, `work/INDEX.md`, `work/usage-log.md` and `LICENSE` did not exist until step 8 — the check-layout step-8 run failed on 5 problems, 4 of which were files the harness should have created at `/start` or step 1. Fix: create them at `/start` (even empty), not at step 8.
10. **Leftover-server EADDRINUSE.** A fix-job server outlived its `kill` (only the tsx wrapper died) and kept port 8080, so every later server restart failed with EADDRINUSE while `/health` still answered 200 from the old server — all kit runs up to step 7 actually hit that leftover server. Fix: the run docs should kill the *listening* node PID (via `ss -ltnp`), never just the wrapper; a pre-run port check belongs in the breaker workflow.

### 5.2 Simulation-only errors (do not fix in the harness)

- **Docker cannot run containers on this VM.** Native run was approved by Felix (option 1). `docker compose up` was never verified here; on the event machine (Felix's Mac) it should run. The compose files are the unmodified scaffold recipe.
- **No real Claude Code.** All agents were role-played by this Muse VM; the `/start` → jobs → gates flow was followed manually. Token/cost accounting is therefore n/a (the usage log records it as such).
- **`manual/db-stop.test.ts` not run** (needs Docker). The 503 paths were still exercised: pool-wait 503s occurred 7× in the kit contention runs and 17–19× in the argon2 login bursts, always graceful (never 500).
- **Chat-log export is manual.** `~/.claude/projects` does not exist on this VM, so `tools/export-chat-logs.py` had nothing to read; the logs were written by hand in the agreed format.

## 6. Job runtimes (actual, ET)

Every job's real start–end time and duration, from `work/logs/20261204-1719_2.0.0_s1.md`, `docs/TIMELINE.md`, `docs/METRICS.md` and `git log` commit timestamps (UTC commits converted to ET, −5 h). Gaps between jobs are reporting to Felix and waiting for his "ok", not job time.

| Job | Start ET | End ET | Minutes | Source |
|---|---|---|---|---|
| Preflight | 17:17 | 17:18 | 1 | s1 log (READY logged 17:18; run started 17:17) |
| G1 design gate | 17:21 | 17:28 | 7 | s1 log §G1 |
| J1 scaffold (T1) | 17:29 | 17:34 | 5 | s1 log; merge `f6ab6f4` 17:34 |
| J2 auth (T1) | 17:34 | 17:38 | 4 | s1 log; merge `e4a9bd6` 17:38 |
| J3 classes (T1) | 17:38 | 17:41 | 3 | s1 log; merge `4b71291` 17:41 |
| J4 book (T1) | 17:48 | 17:52 | 4 | s1 log; merge `7feeec1` 17:50 |
| J5 bookings (T1) | 17:56 | 18:00 | 4 | s1 log; merge `1a1d9b2` 18:00 |
| J6 framework/edge (T1) | 18:09 | 18:15 | 6 | s1 log; merge `e06f3f5` 18:16 |
| J7 openapi + docs (T2) | 18:24 | 18:35 | 11 | s1 log; merge `546904e` 18:30 |
| Fix F1 cancelled_at | 18:35 | 18:40 | 5 | s1 log; fix commit `60c74a8` 18:33 |
| G2 twist gate (delta + review + gate) | 18:56 | 19:03 | 7 | s1 log; delta `4663093` 18:58, gate `25e886b` 19:03 |
| TW1 waitlist (T1) | 19:03 | 19:08 | 5 | git log (branch `3e8408a`, merge `47d072f` 19:08) |
| TW2 cancel window + promotion (T1) | 19:08 | 19:14 | 6 | git log (branch `333d797`, merge `643d2f8` 19:14) |
| Twist records | 19:14 | 19:16 | 2 | git log `a78ff20` 19:16 |
| Fix D-24 PROFILE dup | 19:19 | 19:20 | 1 | TIMELINE; merge `78fe028` 19:20 |
| Step 7 full break | 19:22 | 19:24 | 2 | TIMELINE; `work/breaks/break-step7.md` |
| Step 8 docs | 19:28 | 19:42 | 14 | TIMELINE; last step-8 commit `b7a449e` 19:42 |
| G3 submit gate | 19:44 | 20:02 | 18 | Load runs 19:44–19:51 (`work/raw/g3-load.txt`); gate `work/gates/gate-G3.md` — SUBMIT |

Total job time (including G3): **105 minutes**. Total wall clock 17:17 → ~20:10 ET is ≈ 173 minutes; the difference is the gaps between jobs (status reports to Felix, his replies and questions, the 19:16–19:19 wait before the D-24 fix, and the close-out tail after step 8). J7 ran 1 minute over its T2 10-minute timebox (11′); every T1 job stayed inside its 25-minute timebox.

## 7. Numbers (all `ran`, with sources)

- Maker suite: **62/62 green** — `work/raw/g3pre-maker.txt` (on `ab84ba0`) and the final re-run on the submit head (see `work/checks.md`).
- Load suite: **5/5 green** — `work/raw/g3-load.txt` + `work/raw/g3-load-argon2.txt`.
- Sustained 20 RPS × 60 s: p50 4.1 ms, **p95 6.9 ms**, max 24.0 ms, 0×5xx, 0 network errors, send-lag p95 0.8 ms.
- Spike 50 RPS × 10 s: p50 3.2 ms, **p95 5.5 ms**, max 12.8 ms, 0×5xx, send-lag p95 0.5 ms.
- Race: **1×201 + 49×409**, drain 269 ms (h = 5.39 ms/write end-to-end), `confirmed_count` 1, 0×5xx.
- Argon2: register 4.9–5.0 hashes/s (100/100 in two of three runs; 98/100 once, 2×503); login 4.7–5.0 hashes/s (82–83/100, rest 503 pool-wait or 401 for a user whose register 503'd — never 500).
- DB after one load run (fresh `app_load`): 151 users + 1,021 classes + 1 booking + 0 waitlist = 1,173 rows; 8,051,735 → 8,403,991 bytes (+352,256). Largest response body 4,858 bytes.
- Kit: 11 passed / 6 failed (4 × D-21/D-23, 1 × D-25, 1 × D-26 flake) — `work/raw/step7-kit-run1.txt`, `step7-kit-run2.txt`.
- Gates: G1 PASS (`work/gates/gate-G1.md`), G2 PASS (`work/gates/gate-G2.md`), G3 SUBMIT (`work/gates/gate-G3.md`).

## 8. What the harness should change before Saturday (recommendations)

In priority order, from this run's evidence:

1. Preflight: run a real container + add a DB re-provision step (§5.1.1).
2. Kit: read the malformed-id status from CONTRACT; pre-create tokens for the contention probe (§5.1.2, §5.1.5).
3. Generator: emit exactly one PROFILE + a collection smoke check (§5.1.4).
4. `check-layout`: add `tools/gen-openapi.ts` to the allow-list; create `work/checks.md`, `work/jobs/*.md`, `work/INDEX.md`, `work/usage-log.md`, `LICENSE` at `/start` (§5.1.8, §5.1.9).
5. Docs: name the exact vitest commands (no bare `vitest run tests/`) and the kill-the-listener rule (§5.1.7, §5.1.10).
6. Contingency plans (user-ordered, in `reports/additional.md`): per-step remaining-time updates, `/speedup` (AI decides at runtime what to cut, no fixed protected list), `/stop-to-submit` (pause, HTML done/not-done report, push for the judges). These belong in `harness.html` so the judges see them.

## 9. Files

- This report: `docs/FINAL-REPORT.md` (job runtimes in §6)
- Gates: `work/gates/gate-G1.md`, `work/gates/gate-G2.md`, `work/gates/gate-G3.md`
- Handover copies + index: `reports/` (see `reports/README.md` — every number mapped to its source file + commit SHA)
- Full traceability: `docs/TRACEABILITY.md` (R1–R25), `docs/DECISIONS.md` (D-A1…D-31), `docs/CAPACITY.md` §4 (measured load numbers)
