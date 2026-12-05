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
