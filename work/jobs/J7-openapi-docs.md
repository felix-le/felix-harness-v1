# Job J7 — openapi + docs (T2)

- **Tier:** T2 (timebox 10′). Ran 18:24–18:35 ET (11′ — 1′ over the T2 timebox).
- **Branch / worktree / port:** `job/J7-openapi` · `~/workspace/wt-J7` · docs job, no live server.
- **R ids:** R19/R20 (docs: how to run and test), OpenAPI generation.
- **Contract slice:** all 10 operations (8 paths) with the flat error shape and per-endpoint error codes.
- **Files allowed:** `tools/gen-openapi.ts` (generation script — plan amendment), `docs/openapi.json` (8 paths, 10 operations), `README.md` (top block + API table + Architecture).
- **Tests that must pass:** regeneration verified identical on re-run; no app code changed (suite stays 45/45).
- **Affected existing tests:** none (docs only).
- **Breakers:** doc-reviewer (`work/reviews/doc-review-J7.md`): Docs PASS with one open finding F1 (`cancelled_at` missing — a real spec violation, fixed by the F1 fix job) and one limitation L1 ("no error responses" — stale, written before the generator improvement; only the query-params part still stands: routes declare no querystring schemas).
- **Result:** merged `546904e`. The generator was improved in the worktree (Bearer `bearerAuth` scheme + per-endpoint error responses from a CONTRACT-derived table + `ErrorBody` schema; duplicate 409 codes merged into one response description). README "Try it in 2 minutes" + "How this was built" + `git clone <this repo>` placeholders deliberately left for step 8.
