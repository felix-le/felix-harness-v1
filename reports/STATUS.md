# STATUS

| Field | Value |
|---|---|
| Harness | 2.0.0 |
| Base branch | main |
| Branch | main |
| Worktrees open | none |
| run_start | 17:19 ET |
| Cards | C1 token + C2 + C3 + C4 |
| Session | s1 |
| Step | 9 (submit) — G3 DONE; next: ending page + tag `submission` + push |
| Gate | G3 SUBMIT (20:02 ET, with layout exceptions D-29/D-30/D-32/D-33 documented) |
| Job | G3 gate written (`work/gates/gate-G3.md`): maker 62/62 + load 5/5 on 88016bc; layout --phase submit FAIL on the documented exceptions only |
| Timebox | —' / —' |
| Next fixed time | n/a in simulation (event-day fixed times do not apply); G3 gate, then tag `submission` + push |
| Open escalations | none |
| Last green commit | 88016bc (final maker re-run 62/62 on 88016bc) |
| External AI | allowed (Felix confirmed 17:17 ET) |
| Muse API | OFF (no key; not a failure) |
| Gemini API | ON via connector (model gemini-flash-latest; gemini-2.5-flash:generateContent 404s) |
| Last compaction | — |
| Overruns | 0 |
| Stops outside gates | 0 |
| run_start_utc | — (U0 N/A in simulation: no Claude Code usage API on this VM) |
| last_usage_reading | — (N/A in simulation) |
| Usage limit (UX) | — (N/A in simulation) |
| Spec | work/spec.md, sha256 4d7074e1d3f37449632ffd4e917a4ec8f5c33a35d3b690445ae17cade4f3ef99, source ~/workspace/your_files/harness-v2-test-spec.md, public: yes (Felix 17:17 ET) |

## Self-corrections
| Time ET | What was wrong | What changed |
|---|---|---|
| 17:27 | `plan.md` §2 omitted `classes.confirmed_count`, yet I1/I3 relied on it; R3 mapped to I8 (UUID) instead of a future-date invariant; CAPACITY §4 argon2 target blank, two timeouts underived | Architect review (Gemini, 3 findings): column added, I12 + X21 added, argon2 target + derivations filled (D-15/16/17) |
| 17:31 | `runMigrations` used `join(__dirname, '..', 'migrations')` — wrong under compiled `dist/` (ENOENT, server would not start) | Path is now `join(process.cwd(), 'api', 'migrations')` — correct in tsx dev, dist, and Docker |

## Handover (user order 18:35 ET)
After the run finishes (twist + G2 + G3 + final report): create `reports/` at the repo root with COPIES of all reports + an index README linking every number to its real data (source file + commit SHA), so Felix can feed it to an AI to read and reverse-engineer/upgrade the old harness. All reports in English (user order 18:37 ET — including the final report). Plus `reports/additional.md` (user order 19:14 ET): contingency plans — per-step remaining-time updates (e.g. "4h until done"), `/speedup` (confirm once, then cut non-essentials / reduce later steps; what to cut is decided by the AI at runtime — Felix 19:15 ET), `/stop-to-submit` (pause, HTML done/not-done report, push for the judges); these can go into harness.html. Then push to GitHub.
