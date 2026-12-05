# Twist job TW2 — cancel window + auto-promotion (R24, R25)

- **Tier:** T1 (timebox 25′). Part of Twist 1 (G2 PASS 19:06 ET).
- **Branch / worktree / port:** `job/twist-cancel-window` · `~/workspace/wt-twist-cancel` · maker DB `app_twist2`, breaker port 8094 (DB `app_twist2_breaker`).
- **R ids:** R24 (auto-promotion), R25 (60-min cancellation window).
- **Contract slice:** `DELETE /bookings/:id` → 409 `CANCELLATION_CLOSED` within 60 min of `starts_at` (supersedes the old `CLASS_STARTED` for cancel); cancel with a non-empty waitlist promotes the earliest waitlisted user in the same transaction.
- **Files allowed:** `api/src/errors.ts` (`CANCELLATION_CLOSED` helper), `api/src/routes/bookings.ts` (cancel rewritten: class-row lock first, window `starts_at < now() + interval '60 minutes'`, promotion in the same transaction — earliest entry deleted, CONFIRMED booking inserted, counter unchanged, remaining compacted; D-T10 defensive check), `tests/bookings.test.ts` (cancel-started test updated per B1 + 6 new tests: X24 edges, already-cancelled order, X23 promotion + chaining, X26 no-steal).
- **Tests that must pass:** full suite 62/62 after this job.
- **Affected existing tests:** all earlier suites (must stay green).
- **Breakers:** live smoke on a fresh DB/port → cancel A 200 → B has a CONFIRMED booking, waitlist only C at position 1, `confirmed_count` 1, `spots_left` 0; D books directly → 409 `CLASS_FULL` (cannot steal the spot); cancel at 30 min → 409 `CANCELLATION_CLOSED`; cancel at 2 h → 200. Invariant checks on `app_twist2`: I13/I1–I3/waitlisted-CONFIRMED 0 violations; I5/I15 query shows 1 row — test artifact (the "already-cancelled beats the window" test moves `starts_at` after a valid cancel), not an app violation.
- **Result:** merged `643d2f8`.
