# Job J4 — book (R6, R12, R13, R17)

- **Tier:** T1 (timebox 25′). Ran 17:48–17:52 ET (4′).
- **Branch / worktree / port:** `job/J4-book` · `~/workspace/wt-J4` · maker port 8084 (DB `app_j4`), breaker port 8085 (DB `app_j4_breaker`).
- **R ids:** R6 (book → 201, rule order 404 → 422 → 409 → 409), R12 (atomic capacity check), R13 (max 1 CONFIRMED per user/class), R17 (50-parallel race).
- **Contract slice:** `POST /classes/:id/book` (auth) → 201 `{booking}` (flat entity, D-28) / 404 / 422 `CLASS_STARTED` / 409 `CLASS_FULL` / 409 `ALREADY_BOOKED`.
- **Files allowed:** `api/migrations/004_*.sql` (bookings + partial unique index + indexes), `api/src/routes/book.ts` (transaction: `SELECT ... FOR UPDATE` on class row → started check → conditional `UPDATE classes SET confirmed_count = confirmed_count + 1 WHERE confirmed_count < capacity` → INSERT; 23505 → `ALREADY_BOOKED`), `api/src/errors.ts` (`classStarted` / `classFull` / `alreadyBooked` helpers — plan amendment), `api/src/app.ts` (register bookRoutes only — plan amendment).
- **Tests that must pass:** `tests/book.test.ts` (30 tests, incl. race X1).
- **Affected existing tests:** `tests/auth.test.ts`, `tests/classes.test.ts`, `tests/smoke.test.ts` (must stay green).
- **Breakers:** test + security: vitest rerun 30/30 on the clean worktree; live 10-way parallel race on a fresh DB/port → 1×201 + 9×409 `CLASS_FULL`, `confirmed_count` 1. Race X1 passed on the first run (50 parallel → 1×201 + 49×409, 0×5xx). Probe artifact: the first live probe sent `Content-Type: application/json` with an empty body → 400 for all 10 (the app correctly rejects an empty JSON body); fixed by dropping the header.
- **Result:** merged `7feeec1`.
