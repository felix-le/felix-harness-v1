# Job <n> — <R ids>

- **Tier:** T1 | T2 | T3 (timebox 25' | 10' | 10')
- **Branch / worktree / port:** `job/J<n>-<slug>` · `<worktree path>` · `API_PORT=<8081|8082>`, compose `-p j<n>`
- **R ids:** R?
- **Contract slice:** (copy the endpoint lines from docs/CONTRACT.md)
- **Files allowed:** (exact paths; the maker edits or creates nothing else. Checked with `git status --porcelain` before commit; whitelist `work/`, `work/logs/`, `docs/TRACEABILITY.md`, `docs/METRICS.md`, `docs/TIMELINE.md`)
- **Tests that must pass:** (test names or files)
- **Affected existing tests:** (found by `grep` on the files this job touches; they must stay green: maker gate)
- **Breakers:** T1 two separate · T2 one combined run (two files) · T3 re-run existing tests
- **Fix of:** (link to work/breaks/break-*.md, only for a fix job)
