# Usage log

Usage readings for this run (U0 before step 1, U3 after G3). The scribe records the reset time of both limits with each reading.

**Simulation note:** this run was role-played on a Muse VM — no real Claude Code ran, so there is no Claude Code usage API and no session logs for `tools/usage-report.py` to read. The token proxy (`usage-report.py` at every job/gate boundary) could not run either. All readings below are therefore n/a, recorded honestly rather than invented.

| Point | Real time | 5-hour limit used % | 5-hour resets at | Weekly · all models used % |
|---|---|---|---|---|
| U0 (before step 1) | 17:18 ET 2026-12-04 | n/a in simulation (no usage API on this VM) | n/a | n/a |
| U3 (after G3) | (filled after G3) | n/a in simulation | n/a | n/a |
| UX (a limit was hit: when, what stopped; reset time of both limits) | — | No limit was hit: no real Claude Code ran | — | — |

Calibration (from the 2026-12-03 practice run, for the real event day): `tokens_per_point ≈ 0.57M` (hypothesis — replace with measured values at the first real hit).
