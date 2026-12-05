# Beyond the spec

Risks the spec does not mention, and how they are handled. **Every row has a passing test.** No test, no row.

| Id | Risk | Decision | Code | Test |
|---|---|---|---|---|
| B1 | Oversize body (> 10 KB) could hang the connection or crash the parser | 413 `VALIDATION`, connection stays readable; oversize without a token → 401 wins (D8); oversize with a bad token → 413 (D-19) | `api/src/app.ts` (body-limit drain hook) | `tests/edge.test.ts` — X16 oversize → 413 with token, 401 without; error-order oversize + bad token → 413; kit oversize probes (Content-Length + chunked) PASS |
| B2 | Unknown `Content-Type` (e.g. `text/plain` with a JSON body) — Fastify 5 parses it as a raw string instead of rejecting it | Explicit parsers: `text/plain` → 415, `'*'` catch-all → 415 | `api/src/app.ts` (`addContentTypeParser`) | `tests/edge.test.ts` — X15 wrong Content-Type → 415; without a token → 401 |
| B3 | Duplicate email with different casing creates two accounts | Email lowercased on register and login; uniqueness is case-insensitive (D-20) | `api/src/auth.ts` | `tests/auth.test.ts` — email case variants are the same user → 409; login accepts a different-case email |
| B4 | `?limit` above 100 could return unbounded lists | `limit` clamps to 100 (D5); bad page/limit → 400 | `api/src/validate.ts` | `tests/classes.test.ts` — limit above 100 clamps to 100 |
| B5 | NUL byte (`\u0000`) in a string field could break Postgres (`22P02`/`22021`) or leak internals | NUL → 400 `VALIDATION`, data unchanged; DB error codes mapped, never a 500 | `api/src/errors.ts` (`mapError`), `api/src/validate.ts` | `tests/edge.test.ts` — X17 NUL byte → 400, data unchanged; kit NUL probe (passes in isolation; flaky at the 10s timeout in full-kit runs — D-26) |
| B6 | 15,000-char id in the path could 414 or leak framework internals | Malformed uuid → 400 `VALIDATION` (spec rule); never 414 / 5xx | `api/src/validate.ts` (`isUuid`) | `tests/edge.test.ts` — X18 15,000-char id → 400; kit long-id probes expect 404 instead (D-21/D-23, spec wins) |
| B7 | Auth must beat validation: a bad body with a bad/missing token must not leak which check failed first | `onRequest` auth hook (never `preHandler`), so 401 wins over 400 | `api/src/app.ts` | `tests/edge.test.ts` — error order: bad token + bad body → 401; no token + bad body → 401 |
