# work/ — index

Flow records of this run, kept as evidence of how the app was built. Nothing here is deleted. Written by the scribe at step 8 (the run was simulated on a Muse VM, so some scribe artifacts were written late — see the notes).

| File | What it is |
|---|---|
| `STATUS.md` | Current step, job, gate, timebox, last green commit |
| `INDEX.md` | This file |
| `README.md` | What each record file is and who writes it |
| `spec.md` | The spec, verbatim (sha256 `4d7074e1d3f37449632ffd4e917a4ec8f5c33a35d3b690445ae17cade4f3ef99`) |
| `requirements.md` | R1–R25 requirements and A1–A10 ambiguities (reader) |
| `plan.md` | Planner: cards, data model, job list with tiers |
| `checks.md` | Every check run, with tier `ran` / `read` / `hypothesis` (starts at step 7 — earlier checks live in the session log) |
| `usage-log.md` | Usage readings U0/U3 (n/a in simulation — no Claude Code usage API on this VM) |
| `twist-1.md` | The twist, verbatim as received |
| `twist-delta-1.md` | Twist delta plan (R21–R25, breaks B1–B3, domain-pack deltas) |
| `domain/contract-decisions.md` | Domain pack: contract decisions D1–D16 |
| `domain/invariants.md` | Domain pack: invariants I1–I15 with check queries |
| `domain/attack-cases.md` | Domain pack: attack cases X1–X27 |
| `gates/gate-G1.md` | G1 verdict: PASS |
| `gates/gate-G2.md` | G2 verdict: PASS |
| `gates/gate-G3.md` | G3 verdict (written at G3) |
| `reviews/arch-review-G1.md` | Architect review before G1 (Gemini) |
| `reviews/arch-review-G2.md` | Architect review of the twist delta (Gemini) |
| `reviews/doc-review-J7.md` | Doc-review after J7 (found F1) |
| `reviews/doc-review-step8.md` | Doc-review step 8, rounds 1–2 (Gemini): PASS |
| `jobs/*.md` | One file per job (J1–J7, fix F1, TW1, TW2, fix D-24, docs step 8) |
| `breaks/break-step7.md` | Step-7 full break record (maker 62/62, kit 11/17) |
| `logs/20261204-1718_preflight.md` | Preflight log (READY, native deviation) |
| `logs/20261204-1719_2.0.0_s1.md` | Session log, the running record of the whole run |
| `raw/` | Raw outputs: Gemini reviews, vitest runs (step 7, G3-pre) |
| `templates/` | Blank templates (STATUS, job, checks, break, decision-card) |
