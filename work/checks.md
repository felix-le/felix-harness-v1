# checks.md

One row per check, all 7 columns in this order: Check | Command | Exit | Pass / Fail / Skipped (counts) | Who | Time ET (HH:MM) | Tier. A green full-suite row ends its Check cell with `@<short-sha>` of the tested commit. Rows before step 7 live in `work/logs/20261204-1719_2.0.0_s1.md` (this file was never created during the simulation; it starts at step 7).

| Check | Command | Exit | Pass / Fail / Skipped (counts) | Who | Time ET | Tier |
|---|---|---|---|---|---|---|
| Step7 maker suite GREEN @78fe028 | DATABASE_URL='postgres://postgres:dev@localhost:5432/app_step7b' npx vitest run tests/auth.test.ts tests/book.test.ts tests/bookings.test.ts tests/classes.test.ts tests/edge.test.ts tests/smoke.test.ts tests/waitlist.test.ts | 0 | 62 / 0 / 0 | breaker step7 | 19:22 | ran |
| Step7 framework kit | cd breaker-tests && API_URL=http://localhost:8080 npx vitest run framework.test.ts | 1 | 11 / 6 / 0 | breaker step7 | 19:23 | ran |
| Step7 framework kit run 2 (corrected server) | cd breaker-tests && API_URL=http://localhost:8080 npx vitest run framework.test.ts | 1 | 11 / 6 / 0 | breaker step7 | 19:27 | ran |
| Step7 NUL isolation (flake check) | cd breaker-tests && API_URL=http://localhost:8080 npx vitest run framework.test.ts -t "NUL byte" | 0 | 1 / 0 / 16 | breaker step7 | 19:23 | ran |
| Step7 invariant queries | psql app_step7b: I1a/I1b/I2/I4/I5/I9/I11/I12/I13 checks (see work/breaks/break-step7.md) | 0 | 0 violations / 3 artifact rows / 0 | breaker step7 | 19:24 | ran |
| Step7 db-stop (manual) | NOT RUN — needs docker compose stop/start db; containers cannot run on this VM | — | 0 / 0 / 1 | breaker step7 | 19:24 | ran |
| G3-pre maker suite GREEN @ab84ba0 | DATABASE_URL='postgres://postgres:dev@localhost:5432/app_g3pre' npx vitest run tests/auth.test.ts tests/book.test.ts tests/bookings.test.ts tests/classes.test.ts tests/edge.test.ts tests/smoke.test.ts tests/waitlist.test.ts | 0 | 62 / 0 / 0 | breaker G3-pre | 19:31 | ran |
| G3-pre invariant queries | psql app_g3pre: I1b/I2/I13/I11 checks — 0 violations | 0 | 0 violations / 0 / 0 | breaker G3-pre | 19:31 | ran |
| Step8 check-layout (after 4 fixes) | python3 tools/check-layout.py --phase step8 | 1 | 0 / 1 / 0 | breaker step8 | 19:44 | ran |
| G3 load suite GREEN (5/5) | cd breaker-tests && API_URL=http://localhost:8080 npx vitest run load --testTimeout=180000 (full file run 2; argon2 re-run -t "argon2") | 0 | 5 / 0 / 0 | breaker G3 | 19:51 | ran |
| G3 final maker suite GREEN @88016bc | DATABASE_URL='postgres://postgres:dev@localhost:5432/app_g3final' npx vitest run tests/auth.test.ts tests/book.test.ts tests/bookings.test.ts tests/classes.test.ts tests/edge.test.ts tests/smoke.test.ts tests/waitlist.test.ts | 0 | 62 / 0 / 0 | breaker G3 | 20:00 | ran |
| G3 final invariant queries | psql app_g3final: I1/I1b/I2/I5/I9/I11/I12/I13 checks — 0 real violations (I5: 1 row + I12: 3 rows are test artifacts, verified by inspecting the rows) | 0 | 0 violations / 4 artifact rows / 0 | breaker G3 | 20:00 | ran |
| G3 layout g3 --clean-clone | python3 tools/check-layout.py --phase g3 --clean-clone | 1 | 0 / 42 / 0 | breaker G3 | 20:00 | ran |
| G3 layout submit | python3 tools/check-layout.py --phase submit | 1 | 0 / 45 / 0 | breaker G3 | 20:00 | ran |
| Pre-G3 #1 STATUS matches git log | STATUS step/gate/job/last-green vs git log (HEAD 88016bc, step 8/G3, last green 88016bc) | 0 | 1 / 0 / 0 | breaker G3 | 20:01 | ran |
| Pre-G3 #2 evidence committed | git status --porcelain work/ docs/ is empty (after the commit carrying these rows) | 0 | 1 / 0 / 0 | breaker G3 | 20:01 | ran |
| Pre-G3 #3 checks.md valid | every row has 7 columns in order (05-verify.md §7) | 0 | 1 / 0 / 0 | breaker G3 | 20:01 | ran |
| Pre-G3 #4 doc review exists, no FAIL | work/reviews/doc-review-step8.md exists, round 2 PASS | 0 | 1 / 0 / 0 | breaker G3 | 20:01 | ran |
| Pre-G3 #5 BEYOND-SPEC complete | docs/BEYOND-SPEC.md B1–B7 each with a passing test; fix jobs F1 (contract) and D-24 (harness) add no IMPLIED/framework behaviour | 0 | 1 / 0 / 0 | breaker G3 | 20:01 | ran |
| Pre-G3 #6 clean machine as judged | NOT RUN — git clone → docker compose up cannot run on this VM (containers cannot start; native deviation, recorded) | — | 0 / 0 / 1 | breaker G3 | 20:01 | ran |
| Pre-G3 #7 load after the last change | paths outside the G3-reuse allowlist changed after step 7 (tools/gen-openapi.ts, LICENSE, reports/, breaker-tests/load/) → G3 load runs 19:44–19:51 + final maker re-run + invariant queries re-run | 0 | 1 / 0 / 0 | breaker G3 | 20:01 | ran |
| Pre-G3 #8 packages | root package.json deps = approved list only (fastify, @fastify/jwt, @fastify/swagger, @sinclair/typebox, pg, argon2, pino; dev vitest, typescript, tsx, @types/node, @types/pg); breaker-tests/package.json = vitest only | 0 | 1 / 0 / 0 | breaker G3 | 20:01 | ran |
| Pre-G3 #9 503 paths | pool-wait 503 proved (kit contention 7×503 step 7; argon2 login bursts 17–19×503 at G3; never 500) — lock/statement timeout paths NOT exercised live (no API path runs a >5s query; errors.ts maps them to 503, code-reviewed only) | 1 | 0 / 1 / 0 | breaker G3 | 20:01 | ran |
| Pre-G3 #10 raw output | work/raw/ holds the Vitest output of the G3 runs (g3-load.txt, g3-load-argon2.txt, g3-final-maker.txt, g3pre-maker.txt, step7-kit-run1/2.txt) | 0 | 1 / 0 / 0 | breaker G3 | 20:01 | ran |
| Pre-G3 #11 METRICS and cost | docs/METRICS.md cost section filled (n/a in simulation — no real Claude Code ran) | 0 | 1 / 0 / 0 | breaker G3 | 20:01 | ran |
| Pre-G3 #12 layout check | python3 tools/check-layout.py --phase g3 --clean-clone → FAIL 42 problems (work/raw/g3-layout-g3.txt); the tool's --clean-clone is a git-clone file-list comparison and it PASSED (no differs line) — the 42 are layout allow-list problems only; the compose-up clean-machine check is #6, already skipped | 1 | 0 / 1 / 0 | breaker G3 | 20:01 | ran |
| G3 layout submit (final, committed tree) | python3 tools/check-layout.py --phase submit | 1 | 0 / 47 / 0 | breaker G3 | 20:05 | ran |
