# Job J3 — classes (R3, R4, R5)

- **Tier:** T1 (timebox 25′). Ran 17:38–17:41 ET (3′).
- **Branch / worktree / port:** `job/J3-classes` · `~/workspace/wt-J3` · maker port 8083 (DB `app_j3`), breaker port 8084 (DB `app_j3_breaker`).
- **R ids:** R3 (create class → 201), R4 (list, pagination, `?date`), R5 (get + `confirmed_count` + `spots_left`).
- **Contract slice:** `POST /classes` (auth) → 201; `GET /classes` (public) → 200 `{items, page, limit, total}`; `GET /classes/:id` (public) → 200 / 404 / 400 malformed uuid.
- **Files allowed:** `api/migrations/003_*.sql` (classes + `confirmed_count` + CHECK constraints), `api/src/validate.ts` (shared id/query helpers — plan amendment), `api/src/routes/classes.ts`, `api/src/db.ts` (INT8 → number parser only — plan amendment), `api/src/app.ts` (register classesRoutes only — plan amendment).
- **Tests that must pass:** `tests/classes.test.ts` (22 tests).
- **Affected existing tests:** `tests/auth.test.ts`, `tests/smoke.test.ts` (must stay green).
- **Breakers:** test + security: vitest rerun 22/22 on the clean worktree; independent native start → wrong-secret token → 401 (HTTP level, deferred from J2 — now verified), NUL byte in title → 400 `VALIDATION` (kit's nulProbe), oversize body → 413.
- **Result:** merged `4b71291`. Test bugs fixed in-job: auth header const froze `Bearer undefined` (build headers per call — recurred in J6); list totals polluted across runs (random 2028 day + relative totals).
