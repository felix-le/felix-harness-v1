# Fix job — cancelled_at (F1, doc-review J7)

- **Tier:** fix job (inherits the fixed defect's tier: T1). Ran 18:35–18:40 ET (5′).
- **Branch / worktree / port:** `job/fix-cancelled-at` · `~/workspace/wt-fix` · maker port 8088 (DB `app_fix`), breaker port 8089 (DB `app_fix_breaker`).
- **R ids:** R9 (cancel → 200 CANCELLED + `cancelled_at` set); spec §2/§4.8.
- **Fix of:** `work/reviews/doc-review-J7.md` finding F1 — a REAL spec violation: spec §2/§4.8 + CONTRACT require `cancelled_at`, but migration 004 had no column, `bookingRow` omitted it, and invariant I5's check SQL referenced the nonexistent column.
- **Files allowed:** `api/migrations/005_add_cancelled_at.sql` (NEW — migration 004 never edited), `api/src/routes/bookings.ts` (cancel sets `cancelled_at = now()`), `api/src/routes/book.ts` (book response returns `cancelled_at`), `tests/bookings.test.ts` + `tests/book.test.ts` (cancel asserts `cancelled_at` set; CONFIRMED shows null in get + list).
- **Tests that must pass:** full suite 46/46 green (was 45).
- **Breakers:** vitest rerun 46/46; independent native start → cancel sets `cancelled_at`; re-book after cancel → 201 `CONFIRMED` with `cancelled_at` null (partial unique index working as designed). Invariant I5's check SQL now runs (column exists).
- **Result:** merged `60c74a8`.
