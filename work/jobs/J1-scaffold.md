# Job J1 — scaffold (R20, R19)

- **Tier:** T1 (timebox 25′). Ran 17:29–17:34 ET (5′).
- **Branch / worktree / port:** `job/J1-scaffold` · `~/workspace/wt-J1` · maker port 8081 (DB `app_j1`), breaker port 8082 (DB `app_j1_breaker`).
- **R ids:** R20 (Fastify + TS + PostgreSQL 16, compose up, port 8080), R19 (empty DB, migrations), R10 (flat error shape infra).
- **Contract slice:** `GET /health` → 200 `{status: "ok"}`; unknown route → 404 flat `NOT_FOUND`.
- **Files allowed:** `package.json`, `tsconfig.json`, `Dockerfile`, `docker-compose.yml`, `api/src/config.ts`, `api/src/errors.ts`, `api/src/db.ts`, `api/src/app.ts`, `api/src/server.ts`, `api/migrations/001_*.sql`, `tests/smoke.test.ts`, `breaker-tests/routes.ts` (PROFILE fill).
- **Tests that must pass:** `tests/smoke.test.ts` (2 tests: health 200, unknown route 404 flat); `tsc` clean.
- **Affected existing tests:** none (first job).
- **Breakers:** test-breaker filled `breaker-tests/routes.ts` PROFILE from CONTRACT (prefix `""`, uuid, bearer, `idRoute` `/classes/:id`, `postRoute` `/classes`, flat `errorCode`, contended 50-way book probe with lazy class setup). Reran the maker's evidence on a clean checkout: vitest smoke 2/2 green; independent native start → `/health` 200, unknown route 404. Framework kit: 18 failed — EXPECTED at J1 (routes not built yet); the kit runs fully at step 8/G3. (Note, found later at D-24: the kit files never collected at all — the "18 failed" was a collection error, not test failures.)
- **Result:** merged `f6ab6f4`. Defect found and fixed in-job: `runMigrations` used `join(__dirname, '..', 'migrations')` — wrong under compiled `dist/` (ENOENT); now `join(process.cwd(), 'api', 'migrations')`. Slip: `git checkout -b` was run in the repo first — fixed immediately (`git checkout main` + `git worktree add`).
