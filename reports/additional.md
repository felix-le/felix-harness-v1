# Additional — contingency plans

Contingency plans for the harness, ordered by Felix (19:14 ET Fri 2026-12-04) for the harness upgrade. Written in English like all reports. These can go into `harness.html` so the judges see the contingency plans.

## 1. Remaining-time updates after each step

After every step finishes, Claude updates the remaining time in one line, so Felix always knows where the day stands. Format: `"<X>h until done"` (or minutes when under an hour), e.g.:

- After `/start` + preflight: "7h30 until done"
- After G1: "7h until done"
- After the build loop (J1–J7): "2h30 until done"
- After the full break (step 7): "1h30 until done"
- After docs (step 8): "45 min until done"

The update uses the event-day fixed times (scaffold 10:45–11:15, build loop 11:15–16:30, full break 16:30–17:30, docs-only after 18:15, time up 19:00) and the actual time spent so far — not a fresh guess each time. If a step overruns its timebox, the update says so plainly ("J7 ran 1 min over its 10-min box; 45 min until done") instead of silently absorbing the overrun.

## 2. `/speedup` — when time feels short

When Felix types `/speedup`, Claude asks **once** to confirm ("Are you sure you want to speed up? This cuts non-essentials and reduces later steps."), and only on confirmation speeds up by cutting non-essential things and/or reducing later steps.

**What to cut is decided by the AI at runtime** (Felix, 19:15 ET) — there is no fixed protected list. The runtime decision weighs, in order:

1. Never cut: the spec's own acceptance criteria (the race, the rule orders, the error shape), any gate verdict, the final green commit, the push.
2. Cut first: second doc-review rounds, extra polish on docs, the walkthrough re-run, load-test repetitions beyond the first green run.
3. Cut next: the architect review on later gates (keep G1's), the security-breaker on T2/T3 jobs, the full-break second run.
4. Cut last: twist jobs (only if the twist itself is unfinished — never cut a started twist job halfway; finish it or drop it whole, and say which).

After cutting, Claude states in one line what was cut and the new expected finish time ("Cut: doc-review round 2 + load re-run. New finish ~18:40.").

## 3. `/stop-to-submit` — pause and submit what exists

When Felix types `/stop-to-submit`, Claude pauses all build work immediately and:

1. Builds an HTML report (`harness.html` or a standalone `stop-report.html`) listing done vs not-done items: each job/gate with DONE / NOT DONE, the last green commit, the current test counts, and any known open defect.
2. Commits everything on the current branch (no new code, docs-only commit if needed for the report).
3. Pushes to GitHub so the judges have the repo link.
4. Reports back in one line: what was submitted, what is not done, and the repo link.

`/stop-to-submit` never starts new work and never waits for a running job to finish cleanly — a half-finished job is left uncommitted on its branch and listed as NOT DONE in the HTML report.

## 4. README and harness docs fixes (ordered 20:16 ET)

### 4.1 README "Built by" block — outline, not prose

Add a block to `README.md` stating the app was built by Claude Code agents under a maker/breaker harness (harness 2.0.0), with:

- Overview with the flow diagram and every agent:
  - `docs/HARNESS-OVERVIEW.md`
  - `harness.html`
  - `beginning.html`
  - `docs/agents.html`
  - `docs/flow.html`
- Details:
  - `docs/HARNESS.md`

Write the whole block as an **outline** (bulleted list), not as one continuous sentence — the run-on form is hard to read.

### 4.2 HTML files must open as GitHub Pages

Every link to an `.html` file must open the **rendered GitHub Page**, not the raw file view on GitHub — the raw view is unreadable. Fix all HTML links in `README.md` (and anywhere else they appear) to point at the GitHub Pages URLs.

### 4.3 Merge the two duplicate harness docs into one

`docs/HARNESS-OVERVIEW.md` and `docs/HARNESS.md` duplicate each other. Merge them into **one canonical file: `docs/HARNESS.md`** (`docs/HARNESS-OVERVIEW.md` merges into it, then is removed). While merging:

- Cut duplicated sections (keep one copy).
- Update anything that changed since the run.
- Delete anything outdated.

The final state has exactly one harness doc: `docs/HARNESS.md`.
