# Architect review — G1 (step 3)

Architect: Opus-equivalent (simulation) + Gemini advice via the `custom.gemini` connector (model `gemini-flash-latest`; raw output saved at `work/raw/gemini-arch-review-G1.txt`). Muse API is OFF (no key).

Time: 17:27 ET. Reviewed: `work/plan.md`, `work/domain/` (3 files), `docs/CONTRACT.md`, `docs/CAPACITY.md` §1–3.

## Finding 1 — `confirmed_count` column missing from the data model (Gemini)
`plan.md` §2 omits `confirmed_count` from `classes`, yet `invariants.md` I1 and `CAPACITY.md` §3 rely on a single conditional `UPDATE` on this counter, and I3 never decrements any counter on cancel. Risk: concurrent bookings crash on a missing column, overbook, or permanently leak seats after cancellations. Fix: add `confirmed_count INT NOT NULL DEFAULT 0` to `classes`; I1 increments it atomically (`WHERE confirmed_count < capacity`); I3 decrements it on cancel in the same transaction.

## Finding 2 — No invariant or test for `starts_at` in the future (Gemini)
`plan.md` §3 maps R3 to "I8 (starts_at future)", but I8 is UUID validation; neither `invariants.md` nor `attack-cases.md` defines or tests that `POST /classes` requires `starts_at` in the future. Risk: a hidden test posting a class with a past `starts_at` gets 201 instead of 400. Fix: add invariant I12 (`starts_at > now()` on create → 400), attack case X21, point R3 at I12.

## Finding 3 — Argon2 target blank, two timeouts underived (Gemini)
`CAPACITY.md` §4 leaves the argon2 row's Assumed target blank, while §3 takes `headersTimeout` (15 s) and `drainStallMs` (5 s) from fallback literals with no derivation. Risk: G1 rejection for an incomplete planner target. Fix: quantify argon2 throughput in §2b (≈ 5 hashes/s hypothesis) and fill §4 Assumed; derive the two timeouts from §2c local timings (headers arrive in one local round trip, ~1 ms; legit bodies ≤ 10 KB arrive in < 100 ms — 15 s and 5 s are 4–50× headroom, not arbitrary).

## Planner revisions (D2)
All three findings applied to `work/plan.md` (data model column, R3 → I12, book/cancel transaction spelled out), `work/domain/invariants.md` (I1/I3 rewritten, I12 added), `work/domain/attack-cases.md` (X12 clarified, X21 added), `work/domain/contract-decisions.md` (D5: `limit` > 100 clamps to 100), `docs/CAPACITY.md` (§2b argon2 row, §3 derivations, §4 Assumed), and `docs/DECISIONS.md` (D-15, D-16, D-17). One small self-correction also applied: J1 now registers `@fastify/swagger` before every route, `/health` included (SCAFFOLD §5b).
