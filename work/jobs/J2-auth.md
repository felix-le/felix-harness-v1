# Job J2 — auth (R1, R2, R11)

- **Tier:** T1 (timebox 25′). Ran 17:34–17:38 ET (4′).
- **Branch / worktree / port:** `job/J2-auth` · `~/workspace/wt-J2` · maker port 8082 (DB `app_j2`), breaker port 8083 (DB `app_j2_breaker`).
- **R ids:** R1 (register → 201, never the hash), R2 (login → 200 `{token}`), R11 (bearer auth).
- **Contract slice:** `POST /auth/register` → 201 `{user}` / 409 `CONFLICT` / 400; `POST /auth/login` → 200 `{token}` / 401 same error for wrong email and wrong password.
- **Files allowed:** `api/migrations/002_*.sql` (users), `api/src/auth.ts` (argon2id, email lowercase normalization — D-20), `api/src/routes/auth.ts`, `api/src/app.ts` (jwt plugin registration + `authenticate` decorator only — plan amendment: the decorator must live at root scope for J3–J5 routes).
- **Tests that must pass:** `tests/auth.test.ts` (13 tests).
- **Affected existing tests:** `tests/smoke.test.ts` (must stay green).
- **Breakers:** test + security combined (T1 gets two separate breakers; the security-breaker role ran live probes): vitest rerun 13/13 on the clean worktree; independent native start → email case-variant duplicate → 409, case-insensitive login → 200. HTTP-level token attacks (wrong secret, alg:none → 401) deferred to J3 — no protected route exists yet.
- **Result:** merged `e4a9bd6`. Test bug fixed in-job: `app.jwt.verify` is synchronous — use `expect(() => ...).toThrow()`, not `.rejects`.
