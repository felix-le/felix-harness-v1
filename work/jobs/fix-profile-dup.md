# Fix job — duplicate PROFILE (D-24)

- **Tier:** fix job (T1). Ran 19:19–19:20 ET (1′).
- **Branch / worktree / port:** `job/fix-profile-dup` · `~/workspace/wt-fix-profile` · port 8080 (DB `app_fixprof`).
- **R ids:** none (harness, not spec).
- **Fix of:** D-24 (`docs/DECISIONS.md`): `breaker-tests/routes.ts` carried two top-level `export const PROFILE` declarations since J1 — the filled PROFILE and a stale `= null`. The kit files could not be collected by vitest/esbuild at all, so the framework kit had NEVER run on this VM; the J1 "18 failed" line was a collection failure, not test failures.
- **Files allowed:** `breaker-tests/routes.ts` ONLY — delete the stale `export const PROFILE: ApiProfile | null = null;` declaration (2 lines).
- **Tests that must pass:** the framework kit collects and runs (was: collection error).
- **Breakers:** kit run 1 (from the worktree): 12 passed / 5 failed — 4 known D-21/D-23 (400 vs 404) + D-25 contention probe 503; NUL passed at 9814ms. Kit run 2: same 5 failures. The fix unblocks the step-7 full break.
- **Result:** merged `78fe028`.
- **Process note:** the fix-job server (node PID 23351, DB `app_fixprof`) outlived its `kill` — only its tsx wrapper was killed — and kept port 8080, so every later `npx tsx api/src/server.ts` restart failed with EADDRINUSE while `/health` still answered 200 from the old server. Found and fixed at step 7 (see `work/breaks/break-step7.md`); kill the listening node PID (via `ss -ltnp`), never just the wrapper.
