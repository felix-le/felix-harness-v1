# Traceability

| R id | Requirement | Code | Tests (maker) | Tests (breaker) | Status |
|---|---|---|---|---|---|
| R1 | `POST /auth/register` → 201, never the hash; dup email 409; invalid 400 | `api/src/routes/auth.ts`, `api/src/auth.ts` | `tests/auth.test.ts` | kit `getToken` (register) | PASS |
| R2 | `POST /auth/login` → 200 `{token}`; wrong email/password → same 401 | `api/src/routes/auth.ts`, `api/src/auth.ts` | `tests/auth.test.ts` | kit `getToken` (login), token cases | PASS |
| R3 | `POST /classes` → 201; validation (title, capacity ≥ 1, future `starts_at`, duration 15–180, `price_cents` ≥ 0) | `api/src/routes/classes.ts`, `api/src/validate.ts` | `tests/classes.test.ts` | kit NUL probe, oversize probes | PASS |
| R4 | `GET /classes` public; page/limit/date; `starts_at` asc; `{items,page,limit,total}` | `api/src/routes/classes.ts` | `tests/classes.test.ts` | — | PASS |
| R5 | `GET /classes/:id` public; `confirmed_count` + `spots_left`; unknown 404, malformed 400 | `api/src/routes/classes.ts` | `tests/classes.test.ts` | kit id probes (D-21) | PASS |
| R6 | `POST /classes/:id/book` → 201 the booking entity (spec §2, flat); rule order 404 → 422 → 409 `CLASS_FULL` → 409 `ALREADY_BOOKED` | `api/src/routes/book.ts`, `api/src/db.ts` (`withTx`) | `tests/book.test.ts` | kit contended probe (D-25) | PASS |
| R7 | `GET /bookings` own only; `?status`; `created_at` desc | `api/src/routes/bookings.ts` | `tests/bookings.test.ts` | — | PASS |
| R8 | `GET /bookings/:id`; other's → 404, never 403 | `api/src/routes/bookings.ts` | `tests/bookings.test.ts` | kit `idRoute` probes (D-21) | PASS |
| R9 | `DELETE /bookings/:id` → 200 the booking entity (spec §2, flat) CANCELLED + `cancelled_at`; already-cancelled 409 | `api/src/routes/bookings.ts` | `tests/bookings.test.ts` | — | PASS |
| R10 | Flat error shape `{"error","message"}` everywhere; codes per §5; unknown route 404 JSON | `api/src/errors.ts`, `api/src/app.ts` | `tests/edge.test.ts`, `tests/smoke.test.ts` | kit routing/error-shape probes | PASS |
| R11 | Bearer auth on bookings + `POST /classes`; public reads; `/health` 200 no auth | `api/src/app.ts` (`onRequest` hook) | `tests/auth.test.ts`, `tests/edge.test.ts` | kit token cases (wrong secret, alg:none) | PASS |
| R12 | Confirmed bookings never exceed capacity; atomic conditional write | `api/src/routes/book.ts`, migration 004 | `tests/book.test.ts` (race X1) | invariant query I1 (step 7: 0 rows) | PASS |
| R13 | Max 1 CONFIRMED booking per user/class | migration 004 partial unique index | `tests/book.test.ts` (X3) | invariant query I2 (step 7: 0 rows) | PASS |
| R14 | Cancel frees the spot (CONFIRMED only) | `api/src/routes/bookings.ts` | `tests/bookings.test.ts` (X4b) | invariant query I3 (step 7: 0 rows) | PASS |
| R15 | No book/cancel after start | `api/src/routes/book.ts`, `api/src/routes/bookings.ts` | `tests/book.test.ts` (X9), `tests/bookings.test.ts` | invariant queries I4/I5 (step 7: 0 real rows) | PASS |
| R16 | Never expose another user's data | `api/src/routes/bookings.ts` (owner filters) | `tests/bookings.test.ts` (X5, X6) | live ownership probes (J5 breaker) | PASS |
| R17 | 50 parallel books, capacity-1 class → 1×201 + 49×409 `CLASS_FULL`, `confirmed_count` 1 | `api/src/routes/book.ts` | `tests/book.test.ts` (X1 race) | kit contended probe (D-25: probe setup 503s; book race itself proved by X1 + G3 race) | PASS |
| R18 | p95 < 300 ms sustained; spike p95 < 1 s | `docs/CAPACITY.md` §3 config | — (load) | CAPACITY §4 measured at G3 | PENDING G3 |
| R19 | Empty DB at start; no seed endpoint; tests create their own classes | migrations 001–006, `api/src/server.ts` | `tests/smoke.test.ts` | README walkthrough (fresh DB, total 0) | PASS |
| R20 | Fastify + TS + PostgreSQL 16; `docker compose up`, port 8080, no `.env` | `package.json`, `docker-compose.yml`, `api/src/config.ts` | `tests/smoke.test.ts` | — | PARTIAL: native run verified on this VM; `docker compose up` not runnable here (containers cannot start — preflight) |
| R21 | `POST /classes/:id/waitlist` → 201 `{entry}`; rule order 404 → 422 → 409 `SPOT_AVAILABLE` → 409 `ALREADY_WAITLISTED` | `api/src/routes/waitlist.ts`, migration 006 | `tests/waitlist.test.ts` | — | PASS |
| R22 | `GET /classes/:id/waitlist` → 200, `position` asc, pagination; unknown 404 | `api/src/routes/waitlist.ts` | `tests/waitlist.test.ts` | — | PASS |
| R23 | `DELETE /classes/:id/waitlist` → 200; not on waitlist 404; positions compact | `api/src/routes/waitlist.ts` | `tests/waitlist.test.ts` | — | PASS |
| R24 | Auto-promotion on cancel: earliest entry → CONFIRMED booking, same transaction | `api/src/routes/bookings.ts`, migration 006 | `tests/bookings.test.ts` (X23) | invariant queries I13/I14 (step 7: 0 rows) | PASS |
| R25 | Cancel only up to 60 min before `starts_at`; inside → 409 `CANCELLATION_CLOSED` | `api/src/routes/bookings.ts`, `api/src/errors.ts` | `tests/bookings.test.ts` (X24) | invariant query I5/I15 (step 7: 0 real rows) | PASS |
