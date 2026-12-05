# Twist job TW1 — waitlist endpoints (R21, R22, R23)

- **Tier:** T1 (timebox 25′). Part of Twist 1 (G2 PASS 19:06 ET).
- **Branch / worktree / port:** `job/twist-waitlist` · `~/workspace/wt-twist-waitlist` · maker DB `app_twist1`, breaker port 8092 (DB `app_twist1_breaker`).
- **R ids:** R21 (POST waitlist), R22 (GET waitlist), R23 (DELETE waitlist).
- **Contract slice:** `POST /classes/:id/waitlist` → 201 `{entry}`; rule order 404 → 422 `CLASS_STARTED` → 409 `SPOT_AVAILABLE` → 409 `ALREADY_WAITLISTED` → 409 `ALREADY_BOOKED` (D-T1); `GET /classes/:id/waitlist` → 200 `position` asc; `DELETE /classes/:id/waitlist` → 200, positions compact.
- **Files allowed:** `api/migrations/006_waitlist.sql` (UNIQUE `(class_id, user_id)` + UNIQUE `(class_id, position)` DEFERRABLE INITIALLY DEFERRED), `api/src/routes/waitlist.ts`, `api/src/errors.ts` (`SPOT_AVAILABLE` / `ALREADY_WAITLISTED` helpers), `tests/waitlist.test.ts` (10 tests: rule order, positions, pagination, compaction, X25 10-way parallel joins → 10×201 positions 1–10).
- **Tests that must pass:** `tests/waitlist.test.ts` (10 tests; full suite 56/56 after this job).
- **Affected existing tests:** all earlier suites (must stay green).
- **Breakers:** live smoke on a fresh DB/port → book 201, joins at positions 1/2, duplicate join → 409, list total 2, DELETE 200 → compacted [1], re-join → position 2, no-token 401, unknown class 404.
- **Result:** merged `47d072f`.
