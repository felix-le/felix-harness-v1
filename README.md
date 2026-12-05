# FitClass Booking API

Booking API for fitness classes: register, log in, list classes, book a seat, and manage your bookings.

**What:** Booking API for fitness classes (Fastify + TypeScript + PostgreSQL 16).
**Run:** `docker compose up` → API on http://localhost:8080 (`GET /health`).
**Test:** `docker compose run --build --rm test` (unit/API) · `npm --prefix breaker-tests ci && npm --prefix breaker-tests test` (black-box, app must be running).

> **Live status:** Step 8 docs round 1 done · Last updated 19:40 ET · Last green commit `ab84ba0` · Maker suite 62/62 green; framework kit 11/17 (4 known spec-vs-kit + 1 probe 503 + 1 flake, documented in [break-step7](work/breaks/break-step7.md))
> This README is updated in real time during the run, at every job and gate boundary. Every number links to its source file.

Built by Claude Code agents under a maker/breaker harness (harness 2.0.0): overview with the flow diagram and every agent: [docs/HARNESS-OVERVIEW.md](docs/HARNESS-OVERVIEW.md) · [harness.html](harness.html) · [beginning.html](beginning.html) · [docs/agents.html](docs/agents.html) · [docs/flow.html](docs/flow.html); details: [docs/HARNESS.md](docs/HARNESS.md).

## Twist 1 — waitlist + 60-min cancellation window (G2 PASS, 19:06 ET)

Mid-day twist, applied after the base spec was green. New endpoints `POST /classes/:id/waitlist`, `GET /classes/:id/waitlist`, `DELETE /classes/:id/waitlist` (positions 1, 2, 3…, auto-promotion of the earliest waitlisted user on cancel) and a 60-minute cancellation window (`409 CANCELLATION_CLOSED` within 60 min of `starts_at`, superseding the old `CLASS_STARTED` for cancel). Full story: [docs/TWIST-LOG.md](docs/TWIST-LOG.md) · delta: [work/twist-delta-1.md](work/twist-delta-1.md) · gate: [work/gates/gate-G2.md](work/gates/gate-G2.md). Merged `47d072f` (TW1) + `643d2f8` (TW2); suite 62/62 green.

## For judges — run and test with Docker

You need only Docker (with Compose). No Node, no `.env`, no accounts, no other setup.

1. Clone and enter the repo:

   ```bash
   git clone https://github.com/felix-le/felix-harness-v1
   cd felix-harness-v1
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

Run against a fresh database (empty, so the first call is register). All calls below were run 19:28 ET 2026-12-04 against the app on `http://localhost:8080` (native run; ids below are from that run — yours will differ, shapes and statuses will not).

```bash
# 1. Health — expect 200 {"status":"ok"}
curl -s http://localhost:8080/health
# {"status":"ok"}

# 2. Register — expect 201, user object, never the password hash
curl -s -X POST http://localhost:8080/auth/register -H 'content-type: application/json' -d '{"email":"demo@fitclass.example","password":"secret123","name":"Demo"}'
# {"user":{"id":"7edb8cbb-2be5-487f-87d7-1f296ef9b1fa","email":"demo@fitclass.example","name":"Demo","created_at":"2026-12-05T00:28:36.209Z"}}

# 3. Login and capture the token — expect 200 {"token":"..."}
TOKEN=$(curl -s -X POST http://localhost:8080/auth/login -H 'content-type: application/json' -d '{"email":"demo@fitclass.example","password":"secret123"}' | sed -E 's/.*"token":"([^"]+)".*/\1/')

# 4. Authenticated create — expect 201 with the class (confirmed_count 0)
curl -s -X POST http://localhost:8080/classes -H 'content-type: application/json' -H "Authorization: Bearer $TOKEN" -d '{"title":"Morning Yoga","description":"60-minute flow","capacity":20,"starts_at":"2027-01-15T09:00:00.000Z","duration_minutes":60,"price_cents":1500}'
# {"id":"f4ded5ff-36a6-4dac-93b1-37d14ae927b3","title":"Morning Yoga","description":"60-minute flow","capacity":20,"confirmed_count":0,"starts_at":"2027-01-15T09:00:00.000Z","duration_minutes":60,"price_cents":1500,"created_at":"2026-12-05T00:28:36.527Z"}

# 5. List classes — expect 200 {"items":[...],"page":1,"limit":5,"total":1} (fresh DB: just the class above)
curl -s "http://localhost:8080/classes?limit=5"

# 6. One class — expect 200 with confirmed_count and spots_left
CID=$(curl -s "http://localhost:8080/classes?limit=1" | sed -E 's/.*"id":"([^"]+)".*/\1/')
curl -s http://localhost:8080/classes/$CID
# {"id":"f4ded5ff-36a6-4dac-93b1-37d14ae927b3","title":"Morning Yoga","description":"60-minute flow","capacity":20,"confirmed_count":0,"starts_at":"2027-01-15T09:00:00.000Z","duration_minutes":60,"price_cents":1500,"created_at":"2026-12-05T00:28:36.527Z","spots_left":20}

# 7. One error case — register the same email again: expect 409 with the flat error shape
curl -s -X POST http://localhost:8080/auth/register -H 'content-type: application/json' -d '{"email":"demo@fitclass.example","password":"secret123","name":"Demo"}'
# {"error":"CONFLICT","message":"Email already registered"}

# 8. Book a seat — expect 201, the flat booking object (id, user_id, class_id, status CONFIRMED, created_at, cancelled_at null)
curl -s -X POST http://localhost:8080/classes/$CID/book -H "Authorization: Bearer $TOKEN"
# {"id":"00611b09-308c-40bf-810c-081f2fcd6338","user_id":"7edb8cbb-2be5-487f-87d7-1f296ef9b1fa","class_id":"f4ded5ff-36a6-4dac-93b1-37d14ae927b3","status":"CONFIRMED","created_at":"2026-12-05T00:28:36.825Z","cancelled_at":null}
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
| POST | `/classes/:id/book` | Book a seat | Bearer; rule order 404 → 422 `CLASS_STARTED` → 409 `CLASS_FULL` → 409 `ALREADY_BOOKED` | 201 the booking object (flat: id, user_id, class_id, status, created_at, cancelled_at) with status `CONFIRMED` | 401; 400; 404; 422; 409 |
| POST | `/classes/:id/waitlist` | Join the waitlist (twist 1) | Bearer; rule order 404 → 422 `CLASS_STARTED` → 409 `SPOT_AVAILABLE` → 409 `ALREADY_WAITLISTED` → 409 `ALREADY_BOOKED` | 201 `{entry}` with `position` (1, 2, 3…) | 401; 400; 404; 422; 409 |
| GET | `/classes/:id/waitlist` | Waitlist, `position` asc | Bearer; `?page`, `?limit` | 200 `{items, page, limit, total}` | 401; 400; 404 |
| DELETE | `/classes/:id/waitlist` | Leave the waitlist; positions compact | Bearer; uuid | 200 `{entry}` (removed entry) | 401; 400; 404 |
| GET | `/bookings` | Your bookings, newest first | Bearer; `?page`, `?limit`, `?status=CONFIRMED\|CANCELLED` | 200 `{items, page, limit, total}` | 401; 400 |
| GET | `/bookings/:id` | One of your bookings | Bearer; uuid (another user's → 404, never 403) | 200 the booking object (flat) | 401; 400; 404 |
| DELETE | `/bookings/:id` | Cancel your booking; the spot is freed (or auto-promotes the earliest waitlisted user) | Bearer; uuid | 200 the booking object (flat) with status `CANCELLED` and `cancelled_at` set | 401; 400; 404; 409 `ALREADY_CANCELLED` / `CANCELLATION_CLOSED` |

## How this was built

| Time ET | Step | Result |
|---|---|---|
| 17:18 | Preflight | READY (native-run deviation: containers cannot start on this VM); hook selftest 11/11 PASS — [preflight log](work/logs/20261204-1718_preflight.md) |
| 17:18–17:21 | Spec intake | `work/spec.md` saved (sha256 `4d7074e1…`), 20 requirements (R1–R20), 10 ambiguities (A1–A10) |
| 17:21–17:28 | G1 design gate | Cards C1 bearer-JWT + C2 + C3 + C4; 7 jobs (6 T1 + 1 T2); architect review 3 findings, all applied; judge 1 challenge, 0 escalations — [gate-G1](work/gates/gate-G1.md) |
| 17:29–18:40 | Build jobs | 8 jobs merged (J1–J7 + fix F1); last green commit `60c74a8`; suite 46/46 green |
| 18:35–18:40 | Breakers (J7 doc-review) | 1 real defect found: `cancelled_at` missing (spec §2/§4.8) — fixed by F1, new migration 005 |
| 18:56–19:15 | Twist + G2 | Waitlist (R21–R23) + auto-promotion (R24) + 60-min cancellation window (R25); G2 PASS 19:06, 0 escalations; TW1 `47d072f` + TW2 `643d2f8`; suite 62/62 — [TWIST-LOG](docs/TWIST-LOG.md) |
| 19:19–19:20 | Fix D-24 | Framework-kit PROFILE declared twice → kit never collected; fixed by deleting the stale `= null` (`78fe028`) |
| 19:22–19:24 | Step 7 full break | Maker suite 62/62 green; framework kit 11/17 (4 known spec-vs-kit 400-vs-404 + 1 probe-design 503 + 1 NUL flake, all documented) — [break-step7](work/breaks/break-step7.md) |
| 19:28– | Step 8 docs | OpenAPI regenerated (9 paths, 13 operations, incl. 3 waitlist endpoints); README walkthrough run for real — this table |
| (pending) | G3 submit | Maker suite 62/0/0 @ab84ba0; framework kit 11/6 (documented, spec wins); tag `submission` — filled after G3 |

Step by step with links to the evidence: [docs/TIMELINE.md](docs/TIMELINE.md). Defects found and fixed: [docs/HARNESS.md](docs/HARNESS.md) §4b.

## Honest limits

- Docker is not verified on this VM — containers cannot start here (runc `setns` blocked), so the app was run natively (Node + local PostgreSQL 16, same port 8080). `docker-compose.yml` ships from the scaffold recipe and is untested in this run. (Full list: [docs/HARNESS.md](docs/HARNESS.md) §4)
- The framework kit's DB-stop test was not run — it needs `docker compose stop/start db`.
- The kit's contention probe 503s under 50 parallel fresh registrations on this VM's 1.5 CPUs (see D-25); the spec's own 50-parallel-book race passes.
- Load numbers (CAPACITY §4) are measured on this VM, not on a judge machine.

## Docs

[CONTRACT](docs/CONTRACT.md) · [DECISIONS](docs/DECISIONS.md) · [BEYOND-SPEC](docs/BEYOND-SPEC.md) · [TWIST-LOG](docs/TWIST-LOG.md) · [TRACEABILITY](docs/TRACEABILITY.md) · [METRICS](docs/METRICS.md) · [CAPACITY](docs/CAPACITY.md) · [TIMELINE](docs/TIMELINE.md) · [HARNESS](docs/HARNESS.md) · [HARNESS-OVERVIEW](docs/HARNESS-OVERVIEW.md)
