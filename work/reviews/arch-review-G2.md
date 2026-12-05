# Architect review — G2 (twist 1 delta)

Reviewer: Gemini (`gemini-flash-latest`, via the `custom.gemini` connector; first call timed out at the network level after 120 s, retry succeeded).
Raw output: `work/raw/gemini-arch-review-G2.txt` (8,630 bytes).
Prompt: `work/raw/gemini-arch-review-G2-prompt.txt`.
Scope: delta only (twist 1: waitlist + 60-min cancellation window). 9 findings (3 blocking, 6 should-fix), 0 suggestions.

## Findings

### 1. [blocking] Cancel must lock the class row first, explicitly
D-T6 claimed the cancel transaction "already holds the class-row lock" because its `FOR UPDATE` join locks both rows. Gemini: a naked `FOR UPDATE` on a join locks rows in plan order, and the waitlist join locks `classes` while cancel locks `bookings` then `classes` — a lock-order hazard. Fix: lock the class row first in `DELETE /bookings/:id` (`SELECT id FROM classes WHERE id = (SELECT class_id FROM bookings WHERE id = $1 AND user_id = $2) FOR UPDATE`), establishing the hierarchy classes → bookings → waitlist.

### 2. [should fix] Waitlist rule order: SPOT_AVAILABLE before ALREADY_WAITLISTED / ALREADY_BOOKED
The twist's stated order must be executed exactly: 404 → 422 → 409 `SPOT_AVAILABLE` → 409 `ALREADY_WAITLISTED` → 409 `ALREADY_BOOKED` (D-T1 5th). A user already waitlisted/booked gets `SPOT_AVAILABLE` when a spot is free — that is the twist's order, not a bug.

### 3. [should fix] DELETE waitlist: check class existence first
R23's 404 covers both "unknown class" and "not on the waitlist"; the messages must differ (`Class not found` vs `Waitlist entry not found`). Query the class first.

### 4. [should fix] Standardize the 60-min boundary arithmetic
D-T4/I5 already say closed iff `starts_at < now() + interval '60 minutes'` (strict; exactly 60:00 before start is allowed). Never write it as `starts_at - now() <= interval '60 minutes'`. Enforced in the TW2 code and tests.

### 5. [blocking] Position compaction can violate UNIQUE (class_id, position) mid-statement
`UPDATE waitlist SET position = position - 1 WHERE position > $2` is order-dependent: PostgreSQL checks immediate unique constraints per row, so shifting 3→2 while row 2 still holds 2 throws 23505. Fix: declare the constraint `DEFERRABLE INITIALLY DEFERRED` (checked at COMMIT, when the state is consistent again).

### 6. [should fix] Direct /book vs waitlist starvation
If a spot freed by cancel could be taken by a direct `/book` while the waitlist is non-empty, waitlisted users starve. Gemini's second option is what the delta already does: cancel atomically promotes, so `confirmed_count` never drops below capacity while waitlist entries exist. No code change; recorded as D-T9 with the invariant argument.

### 7. [should fix] Promotion INSERT must not fail the cancel on 23505
If the promoted user somehow already held a CONFIRMED booking, the generic 23505 → 409 mapping would fail an innocent user's cancel. Fix: check inside the transaction before inserting; if a CONFIRMED booking already exists (unreachable via the API — D-T1 + I14), drop the stale entry and free the spot instead of promoting.

### 8. [blocking] 23505 on waitlist INSERT maps to generic 409 CONFLICT
The code checks explicitly before INSERT (under the class-row lock, so no race), but the backstop must map by constraint name: `waitlist_class_id_user_id_key` → 409 `ALREADY_WAITLISTED`. Name both unique constraints explicitly in migration 006.

### 9. [should fix] GET waitlist envelope must be exactly {items, page, limit, total}
Already specified by R22 and matching `GET /classes` / `GET /bookings`. Enforced in the TW1 code and tests.

## Missed (could not check)
1. Complete migration sequence and SQL schema for `bookings_one_confirmed` (exists in migration 004; TW1 does not touch it).
2. `withTx` nested transactions/savepoints (not needed — no nested use).
3. Test helpers and exact assertion shapes in `tests/waitlist.test.ts` / `tests/bookings.test.ts` (written by TW1/TW2 makers; X22–X27 prove them).
4. JWT token structure / `req.user.sub` type (established at J2: `sub` is the user uuid).

## Planner answers (one pass, per 02-agents.md §5)

- Finding 1: APPLIED — TW2 locks the class row first in cancel (explicit SELECT … FOR UPDATE before the booking query). D-T6 updated to state the explicit hierarchy.
- Finding 2: NO CHANGE — the delta already specifies exactly this order (R21 + D-T1); TW1 implements it in that order and tests X22 assert each step.
- Finding 3: APPLIED — TW1 checks class existence first in DELETE waitlist.
- Finding 4: NO CHANGE — D-T4/I5 already use the strict form; TW2 implements `starts_at < now() + interval '60 minutes'` and X24 tests both sides of the boundary (30 min / 2 h).
- Finding 5: APPLIED — migration 006 declares the (class_id, position) unique constraint `DEFERRABLE INITIALLY DEFERRED`. Compaction tests (X27, X23) exercise 3-entry lists.
- Finding 6: NO CODE CHANGE — recorded as D-T9: no change to `POST /book`, because the invariant "waitlist non-empty ⟹ confirmed_count = capacity" is maintained by atomic promotion (I14) plus the SPOT_AVAILABLE gate on joins (R21 rule 3); a direct book can therefore never take a spot a waitlisted user is owed. Proved by X26.
- Finding 7: APPLIED — TW2 checks for an existing CONFIRMED booking inside the promotion step; on the (unreachable) hit, the stale entry is dropped and the spot frees instead of failing the cancel. Recorded as D-T10.
- Finding 8: APPLIED — migration 006 names both unique constraints explicitly; the waitlist route maps 23505 on `waitlist_class_id_user_id_key` → `ALREADY_WAITLISTED`.
- Finding 9: NO CHANGE — R22 already specifies the envelope; TW1 implements it and X27 asserts it.
