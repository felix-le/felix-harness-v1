# FitClass Booking API

Booking API for fitness classes: register, log in, list classes, book a seat, and manage your bookings.

**What:** Booking API for fitness classes (Fastify + TypeScript + PostgreSQL 16).
**Run:** `docker compose up` → API on http://localhost:8080 (`GET /health`).
**Test:** `docker compose run --build --rm test` (unit/API) · `npm --prefix breaker-tests ci && npm --prefix breaker-tests test` (black-box, app must be running).

> **Live status:** Twist 1 done (G2 PASS) · Last updated 19:15 ET · Last green commit `643d2f8` · 62/62 tests green
> This README is updated in real time during the run, at every job and gate boundary. Every number links to its source file.

Built by Claude Code agents under a maker/breaker harness (harness 2.0.0): overview with the flow diagram and every agent: [docs/HARNESS-OVERVIEW.md](docs/HARNESS-OVERVIEW.md) · [harness.html](harness.html) · [beginning.html](beginning.html) · [docs/agents.html](docs/agents.html) · [docs/flow.html](docs/flow.html); details: [docs/HARNESS.md](docs/HARNESS.md).

## Twist 1 — waitlist + 60-min cancellation window (G2 PASS, 19:06 ET)

Mid-day twist, applied after the base spec was green. New endpoints `POST /classes/:id/waitlist`, `GET /classes/:id/waitlist`, `DELETE /classes/:id/waitlist` (positions 1, 2, 3…, auto-promotion of the earliest waitlisted user on cancel) and a 60-minute cancellation window (`409 CANCELLATION_CLOSED` within 60 min of `starts_at`, superseding the old `CLASS_STARTED` for cancel). Full story: [docs/TWIST-LOG.md](docs/TWIST-LOG.md) · delta: [work/twist-delta-1.md](work/twist-delta-1.md) · gate: [work/gates/gate-G2.md](work/gates/gate-G2.md). Merged `47d072f` (TW1) + `643d2f8` (TW2); suite 62/62 green.

## For judges — run and test with Docker

You need only Docker (with Compose). No Node, no `.env`, no accounts, no other setup.

1. Clone and enter the repo:

   ```bash
   git clone <this repo>
   cd <repo folder>
   ```

2. Start everything with one command (builds the API + PostgreSQL, applies migrations):

   ```bash
   docker compose up
   ```

3. Wait until the API is healthy (first build takes a minute):

   ```bash
   curl -s http://localhost:8080/health
   ```

   Expect HTTP 200. The API base is `http://localhost:8080`; the full contract is [docs/CONTRACT.md](docs/CONTRACT.md) and the machine-readable OpenAPI is [docs/openapi.json](docs/openapi.json).

4. Try the endpoints: the copy-paste walkthrough in [Try it in 2 minutes](#try-it-in-2-minutes) below (health → register → login → create → list → one error case, each with its expected status). A fresh database is empty, so the first call is the register call shown there.

5. Optional — run the test suites (not needed to judge the app):

   ```bash
   docker compose run --build --rm test                                  # unit/API tests (self-contained)
   npm --prefix breaker-tests ci && npm --prefix breaker-tests test      # black-box tests (app must be running; needs Node 22+)
   ```

6. Stop / reset:

   ```bash
   docker compose down        # stop, keep data
   docker compose down -v     # stop and wipe the database (fresh start)
   ```

   If port 8080 is busy on your machine: `API_PORT=8083 docker compose up`, then use `http://localhost:8083`.

- Contract (endpoints, error shape, decisions at gates): [docs/CONTRACT.md](docs/CONTRACT.md)
- Why each choice was made: [docs/DECISIONS.md](docs/DECISIONS.md)
- What the mid-day twist changed and broke: [docs/TWIST-LOG.md](docs/TWIST-LOG.md)
- Which test covers which requirement: [docs/TRACEABILITY.md](docs/TRACEABILITY.md)
- Numbers of the run (time, defects, usage) and the summary page: [docs/METRICS.md](docs/METRICS.md) · [beginning.html](beginning.html) · [ending.html](ending.html) · [docs/agents.html](docs/agents.html) · [docs/flow.html](docs/flow.html)

## Try it in 2 minutes

<!-- Filled in step 8 by the docs maker from docs/CONTRACT.md (real paths, field names, error shape). 5–7 copy-paste calls: health → register → login (capture the token) → one authenticated create → one list/get → one error case. State the expected status and the key body fields for each. If the API has no auth (card C1 = none), skip register/login and say so. Use the credential header CONTRACT names for C1 (token → `Authorization: Bearer`; header mode → that header name; roles → also show one forbidden call, 403, as the error case). If the app is not running at review time, the item is NOT RUN with the reason, never passed. A fresh database is empty: say what the first call must be. The doc-reviewer RUNS every example (tier ran) and pastes the real outputs into work/reviews/doc-review-<n>.md. -->

```bash
# 1. Health — expect 200
curl -s http://localhost:8080/health

# 2. Register — expect <201/200> with <fields>
curl -s -X POST http://localhost:8080/<register-path> -H 'content-type: application/json' -d '{<body>}'

# 3. Login and capture the token — expect <200> with <token field>
TOKEN=$(curl -s -X POST http://localhost:8080/<login-path> -H 'content-type: application/json' -d '{<body>}' | <extract token>)

# 4. Authenticated create — expect <201> with <fields>
curl -s -X POST http://localhost:8080/<create-path> -H 'content-type: application/json' -H "<credential header from CONTRACT, e.g. Authorization: Bearer $TOKEN>" -d '{<body>}'

# 5. List / get — expect <200> with <fields>
curl -s http://localhost:8080/<list-path> -H "Authorization: Bearer $TOKEN"

# 6. One error case — expect <4xx> with the CONTRACT error shape
curl -s http://localhost:8080/<path-that-fails> -H "Authorization: Bearer $TOKEN"
```

## Architecture

```mermaid
flowchart LR
  client -->|HTTP :8080| api[Fastify API]
  api -->|pg pool| db[(PostgreSQL)]
```

Fastify route handlers validate with TypeBox schemas (query params parsed by hand, `coerceTypes: false`), authenticate in `onRequest` via `@fastify/jwt`, and enforce ownership in SQL (`user_id` filters, never a 403). Booking capacity is one conditional `UPDATE` plus a partial unique index inside a single transaction, so no overbooking under concurrency.

## API

Base URL `http://localhost:8080`. All responses are JSON. Authenticated requests send `Authorization: Bearer <token>` (JWT HS256, 24h expiry). Every error has the flat shape `{ "error": "<CODE>", "message": "<text>" }` — full error table and edge cases in [docs/CONTRACT.md](docs/CONTRACT.md); machine-readable schemas in [docs/openapi.json](docs/openapi.json).

| Method | Path | What | How (auth + example) | Success | Errors |
|---|---|---|---|---|---|
| GET | `/health` | Liveness check (`SELECT 1`) | none | 200 `{status: "ok"}` | — |
| POST | `/auth/register` | Register a user | none; `{email, password, name}`, password min 8 chars, email unique (case-insensitive) | 201 `{user: {id, email, name, created_at}}`, never `password_hash` | 400 `VALIDATION`; 409 `CONFLICT` |
| POST | `/auth/login` | Log in | none; `{email, password}` | 200 `{token}` | 400 `VALIDATION`; 401 `UNAUTHENTICATED` (same error for wrong email and wrong password) |
| POST | `/classes` | Create a class | Bearer; `{title, description?, capacity, starts_at, duration_minutes, price_cents}` | 201 class object | 401; 400 |
| GET | `/classes` | List classes, `starts_at` asc | none; `?page` (default 1), `?limit` (default 20, max 100), `?date=YYYY-MM-DD` (UTC) | 200 `{items, page, limit, total}` | 400 |
| GET | `/classes/:id` | One class | none; uuid | 200 class + `confirmed_count` + `spots_left` | 400 (malformed uuid); 404 |
| POST | `/classes/:id/book` | Book a seat | Bearer; rule order 404 → 422 `CLASS_STARTED` → 409 `CLASS_FULL` → 409 `ALREADY_BOOKED` | 201 `{booking}` with status `CONFIRMED` | 401; 400; 404; 422; 409 |
| GET | `/bookings` | Your bookings, newest first | Bearer; `?page`, `?limit`, `?status=CONFIRMED\|CANCELLED` | 200 `{items, page, limit, total}` | 401; 400 |
| GET | `/bookings/:id` | One of your bookings | Bearer; uuid (another user's → 404, never 403) | 200 `{booking}` | 401; 400; 404 |
| DELETE | `/bookings/:id` | Cancel your booking; the spot is freed | Bearer; uuid | 200 `{booking}` with status `CANCELLED` and `cancelled_at` set | 401; 400; 404; 409 `ALREADY_CANCELLED` / `CLASS_STARTED` |

## How this was built

<!-- Filled in step 8 by the docs maker from the log, git log and work/checks.md. Real numbers of THIS run only; the doc-reviewer checks each number against its source. The Live status block at the top is updated at every job/gate boundary (scribe rhythm, same as STATUS); this table is the final record. -->

| Time ET | Step | Result |
|---|---|---|
| <time> | Spec intake | `work/spec.md` saved, <n> requirements, <n> ambiguities |
| <time> | G1 design gate | Cards <C1 mode + Cx>, <n> jobs, <n> review points, <n> escalations |
| <time> | Build jobs | <n> jobs (<n> T1) merged, last green commit `<sha>` |
| <time> | Breakers | <n> defects found, <n> fixed |
| <time> | Twist + G2 | <one line: what changed> (or "no twist") |
| <time> | G3 submit | Tests <pass>/<fail>/<skipped>, tag `submission` |

Step by step with links to the evidence: [docs/TIMELINE.md](docs/TIMELINE.md). Defects found and fixed: [docs/HARNESS.md](docs/HARNESS.md) §4b.

## Honest limits

- <limit> — <why> (full list: [docs/HARNESS.md](docs/HARNESS.md) §4)

## Docs

[CONTRACT](docs/CONTRACT.md) · [DECISIONS](docs/DECISIONS.md) · [BEYOND-SPEC](docs/BEYOND-SPEC.md) · [TWIST-LOG](docs/TWIST-LOG.md) · [TRACEABILITY](docs/TRACEABILITY.md) · [METRICS](docs/METRICS.md) · [CAPACITY](docs/CAPACITY.md) · [TIMELINE](docs/TIMELINE.md) · [HARNESS](docs/HARNESS.md) · [HARNESS-OVERVIEW](docs/HARNESS-OVERVIEW.md)
