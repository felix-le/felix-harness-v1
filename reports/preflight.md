# Preflight — 2026-12-04 17:18 ET (simulation on Muse VM, native-run deviation)

| # | Check | Result | Evidence |
|---|---|---|---|
| 1 | Docker running | PASS | `docker info` prints 29.1.3 |
| 1b | Containers can start (extra, not in the harness check) | FAIL | `docker run hello-world`: overlay mount fails; `--storage-driver=vfs` then runc `setns: operation not permitted`; `--privileged` and `seccomp=unconfined` fail the same way. VM kernel blocks container namespaces. **Finding: preflight check 1 only checks the version, so it PASSES while no container can run.** |
| 2 | Images cached | FAIL → N/A | `node:22-alpine`, `postgres:16-alpine` not present. Pulls skipped: containers cannot start on this VM, so cached images are useless here. Native run approved by Felix (option 1). |
| 3 | Port 8080 free | PASS | node bind test exit 0 |
| 4 | GitHub CLI logged in | PASS | `gh auth status`: felix-le, Active |
| 4b | GitHub account shown | PASS | `gh api user` → felix-le |
| 5 | Git identity | PASS | Felix Le / felix-le@users.noreply.github.com |
| 6 | Node for breaker tests | PASS | v24.22.1 (≥ v22.18) |
| 7 | Python for the hook | PASS | Python 3.12.3 |
| 8 | Hook fires | PASS | `bash .claude/hooks/selftest.sh`: 11/11 PASS |
| 9 | Harness files present | PASS | CLAUDE.md, .gitignore, .claude/agents, .claude/skills/flow, .claude/commands, tools/muse-review.sh, tools/gemini-review.sh, breaker-tests/helpers.ts all exist |
| 9b | Muse API key | OFF (exit 1) | Not a failure per the harness. No Muse key provided. |
| 9c | Gemini API key | OFF (exit 1) | Not a failure per the harness. Key is held in the Muse secure vault (connected); the vault never reveals the value, so it cannot be pasted into `.env` for the script. At the review step Gemini will be called through the connector instead of `tools/gemini-review.sh`. Recorded as a simulation deviation. |
| 10 | Spec present | SKIP | Before `/start` intake, as expected. |
| 11 | Auto-compact is on | CHECK | Simulation: no Claude Code session, N/A on this VM. State lives on disk (STATUS + logs) as usual. |

Organizer gate (D1): Felix confirmed 17:17 ET — third-party AI allowed freely ("được dùng thoải mái").
Spec public: Felix confirmed 17:17 ET — spec may be public freely ("public thoải mái vô tư").

Native-run deviation (approved by Felix, option 1): Docker containers cannot start on this VM.
PostgreSQL 16.15 runs natively (cluster 16 main, port 5432, database `app`, role `postgres` / `dev` — the scaffold default `DATABASE_URL`).
The app will run with Node directly; `docker compose up`, the scaffold compose check, and the clean-clone compose check are NOT RUN on this VM and will be marked as such, not as passes.

PREFLIGHT: READY (native-run deviation)
External AI: allowed
Muse API: OFF
Gemini API: OFF (script check; key available via connector at review time)
