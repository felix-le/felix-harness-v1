# Doc review — J7 (openapi + docs)

Reviewer role: doc-reviewer, one combined run. Checked 2026-12-04 ~18:30 ET.
Sources: `docs/CONTRACT.md`, `work/spec.md` (sha256 4d7074e1…), `docs/openapi.json`,
`README.md`, `docker-compose.yml`, `breaker-tests/package.json`, `work/logs/20261204-1719_2.0.0_s1.md`.

## Passes

- README top block: title, one-sentence What, Run (`docker compose up` → :8080),
  Test (compose test service + breaker-tests), Live status block — all present, in order.
  Live status numbers verified against the s1 log: 6 jobs done (J1–J6, last green
  `e06f3f5`); defects found 8, fixed 7 (J1 migrations path, J2 `.rejects` test bug,
  J3 two test bugs, J5 `CLASS_STARTED` 409, J6 `text/plain` 415 + auth-header test bug,
  J7 `cancelled_at` — see finding F1).
- API table: 10 rows, one per CONTRACT endpoint. Methods, paths, auth, success
  statuses and error codes all match `docs/CONTRACT.md` (read in full for this review).
- `docs/openapi.json`: 8 paths, 10 operations — every CONTRACT endpoint present.
  Statuses match the CONTRACT (`POST /auth/register`, `POST /classes`,
  `POST /classes/{id}/book` → 201; the rest 200). Request bodies carry the real
  TypeBox constraints (e.g. register: email format, password minLength 8). Path
  params (`id`) are present on the `{id}` routes. Regeneration is deterministic
  (ran twice, identical output).
- Judge section: `docker compose run --build --rm test` — the compose file defines a
  `test` service (profile `test`); `API_PORT=8083` — compose uses `${API_PORT:-8080}`;
  breaker-tests has its own `package.json`. All docs links in the README resolve
  (`docs/*.md`, `docs/agents.html`, `docs/flow.html`, `beginning.html`, `harness.html`).

## Limitations (recorded, not failures)

- L1: `openapi.json` has no query parameters (`?page`, `?limit`, `?date`, `?status`)
  and no error responses — the routes declare no querystring/response schemas.
  Fixing that needs schema changes in J2–J5 route files, out of J7's scope.
- L2: `GET /documentation/json` is 404 by design (no docs HTTP route in the spec);
  the generator reads `app.swagger()` directly. The README claims no docs route.
- L3: `ending.html` does not exist yet (created at G3 close-out); the README links
  to it. `git clone <this repo>` placeholders remain for step 8.
- L4: "Try it in 2 minutes" and "How this was built" are still template placeholders —
  per the README template, step 8 fills them. The examples in them are NOT RUN
  (they do not exist yet), never passed.
- L5: Docker commands in the judge section are NOT RUN here — Docker cannot run
  containers on this VM (recorded deviation since preflight). Verified by reading
  `docker-compose.yml` instead.

## Finding F1 — SPEC VIOLATION: `cancelled_at` missing from bookings (must fix before G2)

- Spec §2 (Booking entity): `cancelled_at` (null unless cancelled). Spec §4.8:
  `DELETE /bookings/:id` returns `200 {booking}` with status `CANCELLED` and
  `cancelled_at` set. `docs/CONTRACT.md` says the same.
- Implementation: `api/migrations/004_bookings.sql` has no `cancelled_at` column;
  `bookingRow` in `api/src/routes/bookings.ts` returns only
  `{id, user_id, class_id, status, created_at}`; the cancel handler sets only
  `status = 'CANCELLED'`. So a cancelled booking returns no `cancelled_at`, and a
  confirmed booking returns no `cancelled_at: null`.
- Test gap: `tests/bookings.test.ts` (cancel test) asserts status `CANCELLED` and
  the freed spot, never `cancelled_at`.
- The planned invariant check also breaks: `work/domain/invariants.md` I5's SQL
  references `b.cancelled_at` — that column does not exist, so the check errors.
- Fix (separate fix job, not J7): new migration adding `cancelled_at TIMESTAMPTZ`,
  set it on cancel (`cancelled_at = now()`), include it in `bookingRow`, add tests
  (cancel → set; list/get → null while CONFIRMED). Do not edit migration 004
  (already applied).

## Verdict

Docs PASS with one open finding (F1). The README + OpenAPI are correct as far as
they go; F1 is an implementation bug the docs exposed, not a docs error.
