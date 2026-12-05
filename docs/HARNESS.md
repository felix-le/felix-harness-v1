# Harness

This app was written on the day by Claude Code agents. The harness — everything in `CLAUDE.md` and `.claude/` plus the shared breaker test helpers — was prepared before the event, as the rules allow. This page explains how it works and where it is weak.

> **TL;DR**
> - **Makers make** the app, one job at a time.
> - **Breakers break** it with black-box tests; they never read why the code was built that way.
> - **A judge approves** each gate by fixed written rules. No agent grades its own work.

## 1. The idea: makers make, breakers break

No agent grades its own work. The agents that build never test their own output, and the agents that test never read why the code was built that way.

```mermaid
flowchart LR
  spec[work/spec.md] --> reader --> planner --> AR[architect] -->|review| planner
  planner --> G1{judge G1}
  G1 --> maker
  maker -->|commit| TB[test-breaker]
  maker -->|commit| SB[security-breaker]
  TB -->|break report| maker
  SB -->|break report| maker
  maker --> docs[docs] --> DR[doc-reviewer] --> G3{judge G3}
  twist[twist] --> reader
```

| Agent | Side | Sees | Writes |
|---|---|---|---|
| orchestrator (main session) | coordinates | everything | `work/STATUS.md`, job files, logs, commits |
| reader | make | spec | `work/requirements.md` |
| planner | make | spec, requirements | `work/plan.md` |
| maker (new per job) | make | one job file, contract | app code, maker tests |
| architect | review | plan with reasoning, contract draft, CAPACITY §1–3; twist delta | `work/reviews/arch-review-G<n>.md` (advice only; the judge never reads it) |
| judge | approve | options without the reasoning column, rules | `work/gates/gate-G<n>.md` |
| test-breaker | break | spec, contract, running app | `breaker-tests/`, break reports |
| security-breaker | break | spec, contract, running app | `breaker-tests/security/`, break reports |
| doc-reviewer | break | repo (no chat-logs) | `work/reviews/doc-review-<n>.md` |

## 2. Flow and gates

Nine steps from spec to submission (`.claude/skills/flow/SKILL.md`). Three gates are decided by the judge using fixed written rules (`.claude/skills/flow/JUDGE-RULES.md`); only lines no rule covers go to the human (at most 3 per gate).

### G1 — design gate
Approves the contract, data model and job list, after the architect's review and the planner's revision. At most 5 blocking conditions; everything else becomes a Missed item with a named owner.

### G2 — twist gate
Approves the contract change caused by the mid-day twist. The architect reviews the delta first; only the affected parts are rebuilt and re-broken.

### G3 — submission gate
Submit only on evidence that actually ran: all breakers green, clean-machine `docker compose up` on port 8080 with no `.env`, capacity numbers measured. Check only — no fixing at G3.

Each job follows RED → GREEN → new failures only → commit. Jobs that touch auth, ownership, balances or concurrency also go through both breakers, including a **guard proof**: the breaker breaks the protected code in a temporary copy and confirms the test fails.

## 3. Evidence

Every check is a row in `work/checks.md` with its command, exit code and an evidence tier: `ran`, `read` or `hypothesis`. Every row in `docs/BEYOND-SPEC.md` points to a passing test. `work/` and `work/logs/` are kept unedited as the record of the build; raw chat logs are in `chat-logs/`.

## 4. What is enforced by the machine, and what is not

| Rule | Enforcement |
|---|---|
| Only breaker agents write `breaker-tests/` | PreToolUse hook reads `agent_type` (`.claude/hooks/guard-breaker-tests.py`); proven by `.claude/hooks/selftest.sh` (11/11) and end-to-end runs with real subagents on a copy of this harness (30/11–01/12): main session and `maker` blocked, `test-breaker` and `security-breaker` allowed |
| No reading `.env`, no force push, no `rm -rf` | `deny` rules in `.claude/settings.json`; `.env` in `.gitignore` and `/start` stops if `.env` is staged |
| No agent edits `.claude/settings.json` or `.claude/hooks/` | PreToolUse hook on `Write\|Edit\|MultiEdit`, all writers |
| Maker edits only the job's "Files allowed" | Orchestrator runs `git status --porcelain` before each maker-job commit; out-of-scope files block the commit |
| The orchestrator never edits app code | Written rule only |
| Breakers do not read design reasoning | Tool limits in agent files + written rule |
| Contract changes only at gates | Written rule + a DECISIONS or TWIST-LOG row for each change |

**Known limits, stated honestly:**
- The hook guards the Write and Edit tools only. A shell redirect (`echo > breaker-tests/x`) could still write there.
- We first tried a `deny` rule for `breaker-tests/`; it also blocked the breaker subagents, so we moved to the hook.
- The architect may use an outside model (Muse) only if the organizers allow it; otherwise it is Opus, the same family as planner and judge.
- Context is managed by automatic compaction; STATUS is committed at every job/gate boundary and a `SessionStart(compact)` hook re-injects the handoff. The orchestrator cannot measure its own context.
- Maker, planner and judge run on the same model family, so the judge can share the planner's blind spots. We reduce this by giving the judge options without reasoning, and by calibrating the rules in a full dry-run before the event.

## 4b. Defects found → fixed

Filled in step 8 from `work/breaks/break-*.md`; the doc-reviewer checks it.

| Defect | Found by (agent, job) | Fix job | Proving test |
|---|---|---|---|
| `cancelled_at` missing: spec §2/§4.8 requires it, migration 004 had no column, `bookingRow` omitted it, I5's check SQL referenced a nonexistent column | doc-reviewer, J7 | fix F1 (`60c74a8`, migration 005, 004 untouched) | Cancel → `cancelled_at` set; CONFIRMED → null in book/get/list; suite 46/46 |
| `runMigrations` wrong path (`join(__dirname, '..', 'migrations')` fails under compiled `dist/`) | maker, J1 | in-job fix | Smoke tests; server starts from `dist/` |
| `app.jwt.verify` treated as async in tests | maker, J2 | in-job fix (sync `expect(() => ...).toThrow()`) | `tests/auth.test.ts` 13/13 |
| Auth header const froze `Bearer undefined` | maker, J3 (recurred in J6) | in-job fix (build headers per call) | `tests/classes.test.ts` 22/22 |
| `CLASS_STARTED` hardcoded 422, cancel needs 409 | maker, J5 | in-job fix (`classStarted(statusCode = 422)`) | `tests/bookings.test.ts` 37/37 |
| Fastify 5 parses `text/plain` as raw string → 400 instead of 415 | breaker, J6 (X15) | in-job fix (explicit `text/plain` + `'*'` parsers) | `tests/edge.test.ts` X15; suite 45/45 |
| Framework kit never collected: `breaker-tests/routes.ts` carried two `export const PROFILE` declarations since J1 | breaker, twist records (D-24) | fix D-24 (`78fe028`, delete stale `= null`) | Kit collects and runs: 11/17 (step 7) |
| Kit expects 404 for malformed uuids; spec mandates 400 (D-21/D-23) | test-breaker, J1 (recorded, verified at step 7) | none — SPEC wins, documented | Kit long-id + enumeration tests fail with 400 `VALIDATION` (expected); maker X11/X18 pass |
| Kit contention probe 503s: 50 parallel fresh registrations (argon2id) on 1.5 CPUs (D-25) | breaker, step 7 | none — probe-design issue, documented | Spec race X1 passes (1×201 + 49×409); G3 race re-proved |
| Kit NUL test flaky at the 10s timeout (D-26) | breaker, step 7 | none — flake, recorded once | Passes in 492ms in isolation on a quiet machine |

## 5. Where to look
| Question | File |
|---|---|
| What was decided and why | `docs/DECISIONS.md` |
| What we handled beyond the spec | `docs/BEYOND-SPEC.md` |
| What the twist changed | `docs/TWIST-LOG.md` |
| Which test covers which requirement | `docs/TRACEABILITY.md` |
| How long things took, how many defects breakers found | `docs/METRICS.md` |
| What load we assumed, how we sized for it, what we measured | `docs/CAPACITY.md` |
| Step-by-step record | `work/logs/`, `work/` |
