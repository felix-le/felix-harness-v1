# Plan — FitClass Booking API (planner, step 2; revised at step 3 per architect review)

## 1. Card selection

| Card | On? | Mode / reason (spec line) |
|---|---|---|
| C1 Identity & access | ON | `token` — register/login, `Authorization: Bearer`, JWT HS256 (§3); "only the caller's own bookings" (§4.6); not-yours → 404 (§4.7, §4.8). No roles in the spec. |
| C2 Contended resource | ON | Class capacity; 50 parallel requests for 1 seat (§7); one conditional write (§6.1). |
| C3 State & time | ON | Booking states CONFIRMED/CANCELLED (§4.8, §6); `starts_at` cutoffs for book (§4.5) and cancel (§4.8). |
| C4 Collections | ON | `GET /classes` and `GET /bookings` with `page`/`limit`/filters/sort (§4.3, §4.6). |

Fallback lines needed: none. No file upload, no external API/webhook, no UI in the spec.

## 2. Data model

```sql
users(id UUID PK DEFAULT gen_random_uuid(),
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      name TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now());

classes(id UUID PK DEFAULT gen_random_uuid(),
        title TEXT NOT NULL,
        description TEXT,
        capacity INT NOT NULL CHECK (capacity >= 1),
        confirmed_count INT NOT NULL DEFAULT 0
          CHECK (confirmed_count >= 0) CHECK (confirmed_count <= capacity),
        starts_at TIMESTAMPTZ NOT NULL,
        duration_minutes INT NOT NULL CHECK (duration_minutes BETWEEN 15 AND 180),
        price_cents BIGINT NOT NULL CHECK (price_cents >= 0),
        created_at TIMESTAMPTZ NOT NULL DEFAULT now());

bookings(id UUID PK DEFAULT gen_random_uuid(),
         user_id UUID NOT NULL REFERENCES users(id),
         class_id UUID NOT NULL REFERENCES classes(id),
         status TEXT NOT NULL CHECK (status IN ('CONFIRMED','CANCELLED')),
         created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
         cancelled_at TIMESTAMPTZ);
-- one CONFIRMED booking per user per class:
CREATE UNIQUE INDEX bookings_one_confirmed
  ON bookings (user_id, class_id) WHERE status = 'CONFIRMED';
CREATE INDEX bookings_class_status ON bookings (class_id, status);
CREATE INDEX classes_starts_at ON classes (starts_at);
```

Book transaction (one DB transaction): `UPDATE classes SET confirmed_count = confirmed_count + 1 WHERE id = $1 AND confirmed_count < capacity RETURNING id` — if 0 rows, follow-up owner-filtered selects tell full from started from already-booked (rule order per CONTRACT) — then `INSERT INTO bookings …`. Cancel transaction: flip the booking status and decrement `classes.confirmed_count` together.

## 3. Mapping table (every R and A → invariant or T1 item)

| Id | Invariant / T1 item |
|---|---|
| R1 | T1 auth; D7 (code CONFLICT) |
| R2 | T1 auth (JWT HS256, same 401 for wrong email/password); D11 argon2 verify |
| R3 | T1 classes; I12 (starts_at future), I9 (cents) |
| R4 | I10 (stable order, bounded lists); T1 classes |
| R5 | I1 (confirmed_count), I10 |
| R6 | I1 (atomic conditional write), I2 (one CONFIRMED per user), I4 (not started), T1 book + race test X1 |
| R7 | I6 (own only), I10 |
| R8 | I6 (not-yours → 404) |
| R9 | I3 (cancel frees spot), I5 (not started), I11 (CONFIRMED → CANCELLED only) |
| R10 | I7 (flat error shape); T1 framework (error order) |
| R11 | T1 auth (401 before everything else on protected routes) |
| R12 | I1; T1 book |
| R13 | I2 |
| R14 | I3 |
| R15 | I4, I5 |
| R16 | I6 |
| R17 | I1; X1 (50-way race) |
| R18 | CAPACITY §4 (p95 targets); step 7 measurement |
| R19 | T1 scaffold (empty DB, migrations run at start, no seed) |
| R20 | T1 scaffold (Fastify + TS + PG16, port 8080, no .env; native-run deviation) |
| A1 | D1 (JWT expiry 24h) |
| A2 | D10 (DB `now()` UTC, ISO-8601 `Z`) |
| A3 | D2 (description optional) |
| A4 | D3 (past classes included) |
| A5 | D4 (bad `?status` → 400) |
| A6 | D5 (bad `page`/`limit` → 400; `limit` > 100 clamps to 100) |
| A7 | D6 (date filter in UTC) |
| A8 | D11 (argon2 per core default) |
| A9 | D7 (code CONFLICT) |
| A10 | I1 (formula) |

## 4. Decisions (planner; judge approves at G1)

| Id | Decision |
|---|---|
| D1 | JWT expiry 24h (A1; spec silent). Recorded in DECISIONS. |
| D2 | `description` optional on class create (A3). |
| D3 | `GET /classes` includes past classes (A4). |
| D4 | `GET /bookings ?status=<other>` → 400 (A5). |
| D5 | Non-integer / zero / negative `page` / `limit` → 400 (A6); integer `limit` above 100 → clamped to 100 (spec "max 100" is a cap). |
| D6 | `?date` filter uses the UTC date of `starts_at` (A7). |
| D7 | Duplicate-email 409 code is `CONFLICT` (A9). |
| D8 | Oversize body without a token → 401 wins (auth `onRequest` runs before body parsing). CONTRACT states it. |
| D9 | Unknown body fields are ignored, never stored (judge default). |
| D10 | Every time comparison uses the DB's `now()`, UTC; ISO-8601 with `Z` in and out (C3 code hint). |
| D11 | Password hashing is argon2id, core default params (A8). |
| D12 | JWT secret: `JWT_SECRET` env or random per start, never a fixed string (SCAFFOLD §4). |

## 5. Job list (tiers; parallel pairs)

| Job | Tier | Files allowed | Breakers | Depends on |
|---|---|---|---|---|
| J1 scaffold | T1 | `package.json`, `package-lock.json`, `tsconfig.json`, `Dockerfile`, `docker-compose.yml`, `api/src/config.ts`, `api/src/server.ts`, `api/src/errors.ts`, `api/src/db.ts`, `api/migrations/001_init.sql`, `tests/` (smoke only); registers `@fastify/swagger` before every route, `/health` included (SCAFFOLD §5b) | test-breaker (clean checkout, native up + `/health` 200) | — |
| J2 auth | T1 | `api/src/routes/auth.ts`, `api/src/auth.ts`, `api/migrations/002_users.sql`, `tests/auth.test.ts`, `api/src/app.ts` (jwt plugin registration + `authenticate` decorator only) | test-breaker + security-breaker | J1 |
| J3 classes | T1 | `api/src/routes/classes.ts`, `api/src/validate.ts` (shared query/id helpers), `api/migrations/003_classes.sql`, `tests/classes.test.ts`, `api/src/app.ts` (register classesRoutes only), `api/src/db.ts` (INT8 → number parser only) | test-breaker + security-breaker | J1 |
| J4 book | T1 | `api/src/routes/book.ts`, `api/migrations/004_bookings.sql`, `tests/book.test.ts`, `api/src/errors.ts` (CLASS_STARTED / CLASS_FULL / ALREADY_BOOKED helpers), `api/src/app.ts` (register bookRoutes only) | test-breaker + security-breaker (race X1) | J2, J3 |
| J5 bookings | T1 | `api/src/routes/bookings.ts`, `tests/bookings.test.ts`, `api/src/errors.ts` (ALREADY_CANCELLED helper), `api/src/app.ts` (register bookingsRoutes only) | test-breaker + security-breaker | J4 |
| J6 framework/edge | T1 | `api/src/*` (validation + error order only), `tests/edge.test.ts` | test-breaker + security-breaker | J2–J5 |
| J7 openapi + docs | T2 | `docs/openapi.json`, `README.md` (API table), `tools/gen-openapi.ts` (generation script), `work/reviews/doc-review-J7.md` (doc-reviewer report) | doc-reviewer (one combined run) | J2–J6 |
| fix cancelled_at (F1) | T1 | `api/migrations/005_add_cancelled_at.sql`, `api/src/routes/bookings.ts` (bookingRow + cancel UPDATE), `tests/bookings.test.ts` (cancelled_at assertions) | test-breaker (rerun) | J5, J7 |
| TW1 waitlist (twist 1) | T1 | `api/migrations/006_waitlist.sql`, `api/src/routes/waitlist.ts`, `tests/waitlist.test.ts`, `api/src/errors.ts` (SPOT_AVAILABLE / ALREADY_WAITLISTED helpers), `api/src/app.ts` (register waitlistRoutes only) | test-breaker + security-breaker | main (base green) |
| TW2 cancel window + promotion (twist 1) | T1 | `api/src/errors.ts` (CANCELLATION_CLOSED helper), `api/src/routes/bookings.ts` (window check + promotion in the cancel transaction), `tests/bookings.test.ts` (update cancel-started test per B1 + new promotion/window tests) | test-breaker + security-breaker | TW1 merged |

Parallel pairs (judge-approved, file-independent): (J2, J3) after J1 merges. J4 after J2+J3. J5 after J4. J6 after J5. J7 last. TW2 after TW1 (promotion needs the waitlist table).

Native-run notes (simulation deviation, applies to every job): no `docker compose`; the maker gate smoke run is `DATABASE_URL=postgres://postgres:dev@localhost:5432/app_j<n> API_PORT=808<n> npm run start` (per-job database `app_j<n>`, per-job port); `docker compose` files are still written by J1 (they ship), but the compose checks are NOT RUN on this VM.
