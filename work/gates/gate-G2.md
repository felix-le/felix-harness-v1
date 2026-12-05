# Gate G2 — PASS

Judge (simulation, role-played; read the twist delta, the revised CONTRACT, the domain pack diff, the job list, and the raw twist — never `work/reviews/arch-review-G2.md`).

Time: 19:06 ET. Input: `work/twist-delta-1.md`, revised `docs/CONTRACT.md` (3 new endpoint rows + changed cancel row + A11–A14), `work/domain/` (invariants I3/I5 rewritten + I13–I15; attack cases X10 rewritten + X22–X27; decisions D-T1…D-T10), `work/requirements.md` (R21–R25 + QUESTIONS re-answered), `work/plan.md` (TW1/TW2).

## Checks (15-twist-plan §3.1)
- Every new R maps to an invariant/T1 item: R21 → I13 + TW1; R22 → I13 + TW1; R23 → I13 + TW1; R24 → I14 + TW2; R25 → I15 + TW2 — PASS.
- Every broken old rule is listed with the old test to change/delete: B1 (cancel-started test → `CANCELLATION_CLOSED`), B2 (cancel-frees-spot test still passes; promotion test added), B3 (X10 rewritten) — PASS.
- Cards ≤ 4; every new signal has a card: waitlist identity → C1, promotion/join contention → C2, window/positions → C3, waitlist pagination → C4; no new card, no fallback row needed — PASS.
- New error codes in the CONTRACT flat shape (`SPOT_AVAILABLE`, `ALREADY_WAITLISTED`, `CANCELLATION_CLOSED`, all 409); contended conflicts never 5xx (class-row lock + UNIQUE backstops mapped to 409; withTx deadlock retry ×3) — PASS.
- ≤ 5 blocking conditions: the architect's 3 blocking findings (explicit class-row lock first; deferrable position constraint; 23505 mapped by constraint name) are all applied in the delta before this gate; 0 blocking conditions remain — PASS.
- Delta jobs fit the remaining time: TW1 + TW2 are both T1, file-scoped, sequential (TW2 depends on TW1 merged) — PASS.

## Checks (JUDGE-RULES §5, contract)
- CONTRACT is the single source: every twist endpoint has a row with auth, success shape, and error list; the changed cancel row states the supersession explicitly — PASS.
- Twist wins over the old contract wherever they conflict (D-T7: cancel-started → `CANCELLATION_CLOSED`); the old behaviour is recorded as a break (B1), not silently dropped — PASS.
- No [THÊM] that changes spec behaviour beyond the twist; no rate limiting; no package outside the SCAFFOLD list (no new dependencies) — PASS.

## Challenges (judge)
1. **Accepted:** D-T1 (5th waitlist check, `ALREADY_BOOKED`) goes beyond the twist's stated 4-check order. It is required to keep twist §3 true ("a waitlisted user holds no CONFIRMED booking"); without it the promotion INSERT could hit the partial unique index. The twist's stated order is preserved exactly for its 4 checks.
2. **Accepted:** D-T4 boundary (cancel at exactly 60:00 before start is allowed). Exact-boundary tests are timing-flaky; the strict `<` form is implemented and X24 tests both sides (30 min / 2 h).
3. **Noted, accepted:** `docs/openapi.json` will be stale (no waitlist endpoints) until step 8 regenerates it. Recorded in the delta (§ Risks) and in TWIST-LOG; the step-8 doc-reviewer checks it.
4. **Noted:** the architect's first Gemini call timed out at the network level (120 s read timeout); the retry on the same model succeeded. Not a finding against the delta — recorded as a challenge.

## Forbidden checks
- No [THÊM] that changes spec behaviour. No rate limiting. No package outside the SCAFFOLD list. No BEYOND-SPEC row without a test. — PASS.

## Escalations
0. (Standing approval from the human: decide by the priority order, spec wins, no per-gate questions.)

## Verdict
**G2: PASS.** Delta approved: TW1 waitlist (T1), then TW2 cancel window + promotion (T1). Next: TW1.

## Missed
- The deferrable position constraint (finding 5) is unproven until TW1's compaction tests run.
- The explicit class-row-lock-first order in cancel (finding 1) is unproven until TW2's concurrency tests run.
- The promotion path under concurrent cancels (D-T6) is unproven until TW2's tests run.
- The exact-60-minute boundary (D-T4) is untested by design (flaky); X24 covers 30 min / 2 h only.
- `docs/openapi.json` regeneration is deferred to step 8.
