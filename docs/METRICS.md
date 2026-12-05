# Metrics

Generated at G3 from `work/STATUS.md`, `work/checks.md` and `work/breaks/break-*.md`.

| Metric | Value |
|---|---|
| Requirements (R) | 25 (R1–R20 base + R21–R25 twist) — `work/requirements.md` |
| Jobs (T1 / T2 / T3) | 11 jobs: 10 T1 / 1 T2 (J7) / 0 T3 — J1–J7, fix F1, TW1, TW2, fix D-24 |
| Breaker rounds | 11 job breaker rounds (test + security probes per job) + step-7 full break: maker suite + kit run 1 + kit run 2 + NUL isolation = 4 runs |
| Defects found by breakers | 3 real defects fixed (F1 `cancelled_at` missing, D-24 kit never collected, X15 `text/plain` → 415 fixed in-job during J6) + 3 kit findings documented, spec wins (D-21/D-23 400-vs-404 group, D-25 contention probe 503, D-26 NUL flake) |
| Guard proofs run | Hook selftest 11/11 PASS (preflight 17:18) |
| Escalations to the human | 0 (G1: 0, G2: 0; judge challenges decided by rule, spec wins) |
| Timebox overruns | 1: J7 took 11′ vs the T2 10′ timebox (1′ over). All T1 jobs inside 25′. Event-day fixed times N/A in simulation. |
| Time per step | Preflight 17:18; G1 17:21–17:28 (7′); build 17:29–18:40 (71′); twist + G2 18:56–19:15 (19′); step 7 full break 19:22–19:24 (2′); step 8 docs 19:28–19:42 (14′); G3 19:44–20:02 (18′) |
| Time per job (T1 / T2 / T3, vs timebox) | J1 5′ / J2 4′ / J3 3′ / J4 4′ / J5 4′ / J6 6′ (all T1 ≤ 25′) · J7 11′ (T2, 10′ box, 1′ over) · F1 5′ / TW1 5′ + TW2 6′ (twist phase 18:56–19:16 incl. G2 7′ + records 2′) / fix D-24 1′ / step 7 break 2′ / step 8 docs 14′ / G3 18′ (all T1 ≤ 25′) |
| Tokens (total, and average per new maker) | n/a in simulation — no Claude Code usage API on this VM (STATUS: U0 N/A) |
| Capacity: assumed vs measured p95 | see `CAPACITY.md` §4 (measured at G3) |

## Claude usage

Shows what one run costs in Claude usage, and whether a 9-hour day fits the plan limits.

**Tokens and sessions (automatic).** After G3, run:

```
python3 tools/usage-report.py . --since <start time, ISO, UTC>
```

Paste its output below. It reads Claude Code's own session logs (main sessions and every subagent), read-only.

n/a in this simulation: the run was role-played on a Muse VM (no real Claude Code), so there are no Claude Code session logs and no usage API to read. The script was not run.

| Metric | Value |
|---|---|
| Main sessions (incl. `/resume-flow` restarts) | n/a in simulation (no Claude Code) |
| Subagent runs (maker / breakers / other) | n/a in simulation (no Claude Code) |
| Total tokens · output tokens | n/a in simulation (no Claude Code) |
| Tokens by agent type (top 3) | n/a in simulation (no Claude Code) |
| Average tokens per maker | n/a in simulation (no Claude Code) |

**Plan limits (by hand).** The script cannot see these. The flow asks the human for usage twice per run (U0, U3); the `scribe` fills this table and `work/usage-log.md`.

| Point | Real time | 5-hour limit used % | 5-hour resets at | Weekly · all models used % |
|---|---|---|---|---|
| U0 (before step 1) | n/a in simulation (STATUS: U0 N/A, no usage API on this VM) | — | — | — |
| U3 (after G3) | n/a in simulation | — | — | — |
| UX (a limit was hit: when, what stopped; reset time of both limits) | n/a in simulation — no limit was hit because no real Claude Code ran | — | — | — |

**Verdict:**
- Highest 5-hour % seen: n/a in simulation. Did a 5-hour reset happen during the run: n/a (no real Claude Code). Above ~80% before a reset means the real day will likely hit the limit.
- Weekly share of one run (after G3 − before `/start`): n/a in simulation.
- If at risk: fewer parallel makers, or a lighter model for breakers / doc-reviewer.
