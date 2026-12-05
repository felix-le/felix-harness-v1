# Job J6 — framework/edge (R10, R11)

- **Tier:** T1 (timebox 25′). Ran 18:09–18:15 ET (6′).
- **Branch / worktree / port:** `job/J6-edge` · `~/workspace/wt-J6` · maker port 8086 (DB `app_j6`), breaker port 8087 (DB `app_j6_breaker`).
- **R ids:** R10 (flat error shape, error order), R11 (auth beats validation). Attack cases X11, X14–X18.
- **Contract slice:** Error order 401 → 400 → 404 → 409/422; unknown route → 404 flat JSON; wrong `Content-Type` → 415; oversize → 413; NUL → 400; malformed uuid → 400.
- **Files allowed:** `tests/edge.test.ts` (8 tests: X11, X14–X18 + error-order cases), `api/src/app.ts` (415 catch-all parsers only).
- **Tests that must pass:** `tests/edge.test.ts` (8 tests; suite 45/45 after this job).
- **Affected existing tests:** all earlier suites (must stay green).
- **Breakers:** test + security: vitest rerun on the clean worktree (38/38 per the session log — run before the final edge test landed; main agent verified the full suite 45/45 at 18:18); independent native start → 15,000-char id → 400, `application/xml` → 415, unknown route + token → 404 flat.
- **Result:** merged `e06f3f5`. Real bug fixed in-job: Fastify 5 parses unknown content types (`text/plain`) as a raw string → 400 instead of 415 (X15); fixed with `addContentTypeParser('*')` + an explicit `text/plain` parser (the `'*'` catch-all does NOT cover `text/plain` — Fastify's built-in default wins there).
