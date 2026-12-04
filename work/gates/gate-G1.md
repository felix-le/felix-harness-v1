# Gate G1 — PASS

Judge (simulation, role-played; read only the planner's options, the contract draft, the data model, the job list, the raw spec, and `docs/CAPACITY.md` §1–3 — never `work/reviews/arch-review-G1.md`).

Time: 17:28 ET. Input: revised `work/plan.md` (post-architect-revision), `docs/CONTRACT.md`, `work/domain/` (3 files), `docs/CAPACITY.md` §1–3.

## Checks (JUDGE-RULES §9)
- C1 is on with mode `token` and a reason (register/login, Bearer, ownership) — PASS.
- Every spec signal has a card or a fallback line: identity → C1, capacity → C2, states/time → C3, lists → C4; no upload / external API / UI in the spec, so no fallback line is needed — PASS.
- Max 4 cards (C1 + C2 + C3 + C4) — PASS.
- Domain pack has its 3 files — PASS.
- Mapping table: every R (R1–R20) and every A (A1–A10) in `work/requirements.md` points to at least one invariant or T1 item — verified row by row; R3 now points to I12 (starts_at future) — PASS.

## Checks (JUDGE-RULES §5, capacity)
- Every §1 input has a value and a why — PASS.
- Every §2 input has a value, a why, and a source — PASS.
- Every §3 value points to a §2 line: pool → Little's law (§2); body limit → largest contract request; timeouts → pool wait + statement timeout; `headersTimeout` / `drainStallMs` → §2c local timings with headroom — PASS.
- Every §2e trade-off cites a number, a cost, and a switch trigger — PASS.

## Challenges (judge)
1. **Rejected:** the original I1/I3 wording (a "stored counter" with no column in the data model, and cancel never decrementing it). The planner revised: `classes.confirmed_count` is now in the data model with the book/cancel transaction spelled out. The approved version is the revised plan.
2. **Noted, accepted:** the X12/D5 clamp decision (`limit=1000` → 200, capped at 100) is a planner default; hidden tests could read "max 100" as a 400. Risk is recorded in D5 and accepted — the clamp reading matches C4's guidance.
3. **Confirmed:** J1 stays T1 (scaffold errors cost the most downstream); the (J2, J3) parallel pair is approved (file-independent).

## Forbidden checks
- No [THÊM] that changes spec behaviour. No rate limiting. No package outside the SCAFFOLD list. No BEYOND-SPEC row without a test (`docs/BEYOND-SPEC.md` is empty). — PASS.

## Escalations
0. (Standing approval from the human: decide by the priority order, spec wins, no per-gate questions.)

## Verdict
**G1: PASS.** Cards locked: C1 `token`, C2, C3, C4. Next: J1 scaffold (T1).

## Missed
- The native-run per-job DB/port scheme (`app_j<n>`, port `808<n>`) is unproven until J1's smoke run.
- The compose files J1 writes are untested on this VM (containers cannot start here).
- JWT 24h expiry is untested.
- Argon2 throughput (~5 hashes/s) is a hypothesis until step 7 measures it.
- The 50-way race against a live server is unproven until J4.
