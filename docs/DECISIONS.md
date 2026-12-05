# Decisions

Every gate decision, every default used without an answer, and everything we chose not to do. Table only, from the first row — no bullet preamble (a mixed format needed a duplication fix in the 2026-12-03 run).

| Id | Time ET | Decision | Rule / reason | Gate | Who (judge / human / default) |
|---|---|---|---|---|---|
| D-A1 | 17:17 | Third-party AI allowed freely | Organizer gate O1, Felix's answer | preflight | human |
| D-A2 | 17:17 | Spec may be public freely | Felix's answer | preflight | human |
| D-N1 | 17:18 | Native run: local PostgreSQL 16 + Node instead of `docker compose` (containers cannot start on this VM) | Felix chose option 1; preflight log finding #1 | preflight | human |
| D-N2 | 17:18 | Preflight check 1 (docker version) PASSES while no container can run — recorded as harness finding #1 | Evidence: `docker run hello-world` fails (runc `setns`) under every driver/flag tried | preflight | default |
| D-N3 | 17:18 | Gemini review via connector, not `tools/gemini-review.sh` (key in vault, never readable) | Vault never reveals the key value | preflight | default |
| D-N4 | 17:19 | `/start` harness commit is a no-op (init commit 584303e already contains the harness at repo root) | Step-1 deviation ordered by Felix | /start | human |
| D-N5 | 17:19 | No usage readings (U0/U3 N/A in simulation) | No Claude Code usage API on this VM | /start | default |
| D-B1 | 17:20 | Part B overrides Q3–Q11, Q14–Q16 from the spec text (see `work/requirements.md`) | Spec wins | G1 | default |
| D-B2 | 17:20 | Q1/Q2/Q12/Q13 silent → defaults (no CORS, API only, no upload, no external API) | Spec silent → default | G1 | default |
| D-1 | 17:25 | JWT expiry 24h (A1) | Spec silent; 24h is the common default | G1 | default |
| D-2 | 17:25 | `description` optional (A3) | Spec requires `title` only | G1 | default |
| D-3 | 17:25 | Past classes included in `GET /classes` (A4) | Spec sets the sort, no time filter | G1 | default |
| D-4 | 17:25 | Bad `?status` → 400 (A5) | Invalid filter values are validation errors elsewhere in the spec | G1 | default |
| D-5 | 17:25 | Bad `page`/`limit` → 400 (A6) | Same as D-4 | G1 | default |
| D-6 | 17:25 | `?date` uses the UTC date of `starts_at` (A7) | Times are UTC throughout | G1 | default |
| D-7 | 17:25 | Duplicate-email 409 code is `CONFLICT` (A9) | Spec §5 lists `CONFLICT` for duplicate email | G1 | default |
| D-8 | 17:25 | Oversize body without a token → 401 wins | Auth `onRequest` runs before body parsing | G1 | default |
| D-9 | 17:25 | Unknown body fields ignored, never stored | Judge default | G1 | default |
| D-10 | 17:25 | Time comparisons use DB `now()`, UTC; ISO-8601 with `Z` | C3 code hint | G1 | default |
| D-11 | 17:25 | Password hashing argon2id, core default params (A8) | Core default (09-security) | G1 | default |
| D-12 | 17:25 | JWT secret from env or random per start, never fixed | SCAFFOLD §4 | G1 | default |
| D-13 | 17:25 | No rate limiting anywhere | Forbidden by the harness; spec has none | G1 | default |
| D-14 | 17:25 | Per-job native run: database `app_j<n>`, port `808<n>` | Job isolation without containers | G1 | default |
| D-15 | 17:27 | Integer `limit` above 100 clamps to 100 (spec "max 100" is a cap); non-integer/zero/negative → 400 | Architect review finding (X12 wording was ambiguous) | G1 | default |
| D-16 | 17:27 | `classes.confirmed_count` column added to the data model; book/cancel transactions spelled out (conditional UPDATE + INSERT / decrement in the same txn) | Architect review finding 1 (Gemini) | G1 | default |
| D-17 | 17:27 | Invariant I12 (`starts_at` must be in the future at creation → 400) + attack case X21; R3 now maps to I12 | Architect review finding 2 (Gemini) | G1 | default |
| D-N6 | 17:27 | Gemini `generateContent` on model `gemini-2.5-flash` returns 404; model `gemini-flash-latest` works (verified: architect review returned 3 findings) | Retry with another model, per the human's standing approval | G1 | default |
| D-19 | 17:33 | Oversize body + bad token → 413 (only the no-token case is 401-first per D8); the drain hook skips protected routes without an Authorization header so auth answers 401 first | D8 covers only the no-token case; the hook needs the header check to keep both behaviours | J1 | default |
| D-20 | 17:38 | Email uniqueness is case-insensitive: register + login normalize to lowercase | C1 attack case (duplicate registration, case variants → 409) | J2 | default |
| D-21 | 17:38 | PROFILE `idRoute` changed `/classes/:id` → `/bookings/:id` (kit token cases need an auth-required idRoute). HARNESS FINDING: the kit's enumeration + long-id tests expect 404 for wrong-format ids, but the spec mandates 400 for malformed uuids — 4 kit tests will fail at G3 against a spec-correct app | SPEC wins per JUDGE-RULES priority #1; recorded, not hidden | J2 | default |
| D-22 | 17:41 | `capacity` capped at 2^31−1 by schema (INT column); a bigger value → 400, never a 500 from overflow | C2 attack case (past the number limit → 4xx, data unchanged) | J3 | default |
| D-23 | 18:15 | Attack case X18 expects 404 for a 15,000-char id, but the spec mandates 400 for malformed uuids — SPEC wins, same root cause as D-21 (kit + attack cases assume wrong-format → 404) | SPEC wins per JUDGE-RULES priority #1; recorded, not hidden | J6 | default |

| D-T1 | 18:56 | Waitlist join by a user holding a CONFIRMED booking → 409 `ALREADY_BOOKED` (5th check, after the twist's stated 4) | Preserves twist §3 "a waitlisted user holds no CONFIRMED booking"; without it the promotion INSERT would hit the partial unique index | G2 | default |
| D-T2 | 18:56 | `GET /classes/:id/waitlist` returns all entries to any authenticated user | Twist §1.2 has no own-only qualifier, unlike `GET /bookings` | G2 | default |
| D-T3 | 18:56 | `DELETE /classes/:id/waitlist` success body `{entry: <removed entry>}` | Twist states only "200"; mirrors the POST shape | G2 | default |
| D-T4 | 18:56 | Cancel at exactly 60:00 before `starts_at` is allowed; closed iff remaining time < 60 min | "Up to 60 minutes before" is the last allowed moment | G2 | default |
| D-T5 | 18:56 | Waitlist joins take the class-row lock (`FOR UPDATE`); positions MAX+1 inside the lock; UNIQUE `(class_id, position)` + UNIQUE `(class_id, user_id)` as backstops | C2: concurrent joins must not duplicate a position; never 5xx | G2 | default |
| D-T6 | 18:56 | Promotion inside the cancel transaction, which already holds the class-row lock; second concurrent cancel sees the next entry or an empty list — lock hierarchy is explicit: cancel locks the class row FIRST (separate `SELECT … FOR UPDATE`), then bookings, then waitlist (arch-review-G2 finding 1) | C2: one CONFIRMED booking per cancelled spot | G2 | default |
| D-T7 | 18:56 | Cancel of a started class → 409 `CANCELLATION_CLOSED` (not the old `CLASS_STARTED`); book keeps 422 `CLASS_STARTED` | Twist wins over the old contract (JUDGE-RULES priority #1) | G2 | default |
| D-T8 | 18:56 | Waitlist id routes: malformed uuid → 400, unknown class → 404 | Q6 override, same as every other id route | G2 | default |
| D-T9 | 19:05 | No change to `POST /book` for waitlist starvation: the invariant "waitlist non-empty ⟹ confirmed_count = capacity" is maintained by atomic promotion (I14) + the SPOT_AVAILABLE gate on joins (R21 rule 3), so a direct book can never take a spot a waitlisted user is owed | Arch-review-G2 finding 6, second option; proved by X26 | G2 | default |
| D-T10 | 19:05 | Promotion is defensive: if the earliest waitlisted user somehow already holds a CONFIRMED booking (unreachable via the API — D-T1 + I14), the stale entry is dropped and the spot frees instead of failing the cancel | Arch-review-G2 finding 7: a valid cancel must never fail because of another user's stale state | G2 | default |
| D-24 | 19:12 | HARNESS FINDING: `breaker-tests/routes.ts` has carried two top-level `export const PROFILE` declarations since J1 (`f6ab6f4`) — the filled PROFILE (line 42) and the stale `= null` (line 116). The kit files cannot be collected by vitest/esbuild at all, so the framework kit has NEVER run on this VM; the J1 "18 failed" line was a collection failure, not test failures. The 4 known D-21/D-23 kit failures are therefore unverified. Fix (delete the stale declaration) needs a separate fix job before the step-8/G3 full break | Evidence: `git show f6ab6f4:breaker-tests/routes.ts` shows both declarations; `npx vitest run` fails the 2 kit files at collection with "PROFILE has already been declared" | TW1 | default |
| D-25 | 19:23 | HARNESS FINDING: the framework kit's contention probe (`breaker-tests/routes.ts` contended.run) calls `getToken()` per parallel write — 50 fresh register+login (argon2id) in parallel. On this VM (1.5 shared CPUs, pool 20, pool-wait 5s → 503 per CAPACITY §3) several registers 503 during setup, so the probe fails before any book call runs. The 503 is the designed graceful overload response (never a 500); the spec's own race (50 parallel BOOK calls with pre-made tokens, X1) passes. The probe conflates setup load with contended-write load — a kit-design issue, not a spec violation. SPEC wins; do not widen the pool or weaken argon2 to satisfy the probe | Evidence: step-7 kit run 1 (work/raw/step7-kit-run1.txt) + run 2 (work/raw/step7-kit-run2.txt, correctly started server): contention fails `getToken: register -> 503`; server log 7× 503, responseTime 5.9–9.4s; reproduced 4× (2 fix-job runs + step-7 run 1 + run 2) | step 7 | default |
| D-26 | 19:23 | The kit NUL-byte test is marginal at the 10s vitest timeout: passed at 9814ms (fix-job run 1), timed out at 10006ms (step-7 kit run 1) and 10081ms (combined run), passes in 492ms in isolation on a quiet machine. The ~10s is token setup (register+login, argon2) after the contention test saturates the CPU, not the NUL response itself (400 immediate). Flake per 05-verify.md §6: recorded once, no full re-run triggered | Evidence: work/raw/step7-kit-run1.txt; isolation run 19:23 ET `npx vitest run framework.test.ts -t "NUL byte"` → 1 passed in 492ms | step 7 | default |
| D-27 | 19:22 | PROCESS: `npx vitest run tests/` substring-matches `breaker-tests/` (vitest filename filters are substrings), so a bare run also picks up framework.test.ts + manual/db-stop.test.ts — the forbidden combined run (05-verify.md §6). Step 7 first ran combined by mistake: 80 tests, 7 failed (5 kit + NUL timeout + db-stop docker failure). Maker and kit suites must be run with explicit file paths / from their own directories. The combined raw log was overwritten by the isolated maker re-run; its numbers survive only in this row and work/breaks/break-step7.md | Evidence: terminal output of the combined run (7 failed / 73 passed / 80 tests); isolated re-runs: maker 62/62, kit 11/6 | step 7 | default |
| D-28 | 19:40 | Spec `{booking}` (§4.5, §4.8) is read as the spec §2 booking entity returned FLAT (`{id, user_id, class_id, status, created_at, cancelled_at}`), not wrapped in a `booking` key. Evidence: §4.7 says "`200` with the booking" (no wrapper); §4.8 "`200 {booking}` with status `CANCELLED`" describes the entity's own field; when the spec wants a wrapper it spells it out with inner fields (`{user: {id, email, name, created_at}}`, twist `{entry:{id,...}}`). The app returns the flat entity (proved by the README walkthrough outputs + maker tests asserting flat fields). CONTRACT/README/TRACEABILITY fixed to state the flat shape explicitly (doc-review step 8, finding 3) | Evidence: `api/src/routes/book.ts` (flat object literal), `api/src/routes/bookings.ts:47,117` (`bookingRow(...)` flat); `tests/book.test.ts:55-60` asserts `body.status`/`body.user_id` flat; walkthrough 19:28 ET outputs | step 8 | default |

Human overrides of a judge decision after a gate are recorded here too.

## Not done, and why
| Item | Why |
|---|---|
| `docker compose up` run on this VM | Containers cannot start (runc `setns` blocked); native run approved by Felix |
| Clean-clone compose check on this VM | Same as above; compose files still ship (J1) |
| Muse API review | No key; Gemini via connector instead |
