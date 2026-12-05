# Job J5 — bookings (R7, R8, R9, R14, R15, R16)

- **Tier:** T1 (timebox 25′). Ran 17:56–18:00 ET (4′).
- **Branch / worktree / port:** `job/J5-bookings` · `~/workspace/wt-J5` · maker port 8085 (DB `app_j5`), breaker port 8086 (DB `app_j5_breaker`).
- **R ids:** R7 (list own bookings), R8 (get, other's → 404), R9 (cancel → 200 CANCELLED), R14 (cancel frees the spot), R15 (no cancel after start), R16 (never expose another user's data).
- **Contract slice:** `GET /bookings` → 200 own only; `GET /bookings/:id` → 200 / 404; `DELETE /bookings/:id` → 200 CANCELLED + `cancelled_at` / 409 `ALREADY_CANCELLED` / 409 on started class.
- **Files allowed:** `api/src/routes/bookings.ts` (list own-only + `?status` filter, get, cancel in one transaction: already-cancelled check → started check → status flip + counter decrement), `api/src/errors.ts` (`alreadyCancelled` helper — plan amendment), `api/src/app.ts` (register bookingsRoutes only — plan amendment).
- **Tests that must pass:** `tests/bookings.test.ts` (7 tests; suite 37/37 after this job).
- **Affected existing tests:** all earlier suites (must stay green).
- **Breakers:** test + security: vitest rerun 37/37 on the clean worktree; live ownership probes on a fresh DB/port → other user's booking read/cancel → 404 (never 403), other user's list total 0, double cancel → 409 `ALREADY_CANCELLED`.
- **Result:** merged `1a1d9b2`. Bug fixed in-job: `CLASS_STARTED` is 422 for book but 409 for cancel (spec §4.7) — the shared helper hardcoded 422, so the cancel-started test got 422. Fixed to `classStarted(statusCode = 422)`; cancel passes 409.
