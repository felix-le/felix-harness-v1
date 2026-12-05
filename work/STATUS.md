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
| Step | 8 (docs) — DONE; next: G3 submit gate |
| Gate | G2 PASS (19:06 ET); G3 in progress (load runs done 19:44–19:51 ET, gate pending) |
| Job | Step 7 full break done (maker 62/62, kit 11/17); step 8 docs done (OpenAPI 9 paths / 13 ops, doc-review round 2 PASS, check-layout step8 FAIL on 1 item: D-29 gen-openapi.ts); G3 load runs done (sustained p95 6.9 ms, spike p95 5.5 ms, race 1×201 + 49×409, argon2 4.7–5.0 hashes/s) |
| Timebox | —' / —' |
| Next fixed time | n/a in simulation (event-day fixed times do not apply); G3 gate, then tag `submission` + push |
| Open escalations | none |
| Last green commit | ab84ba0 (G3-pre maker re-run 62/62 on ab84ba0; final re-run on the submit head pending) |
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
