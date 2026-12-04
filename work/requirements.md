# Requirements — FitClass Booking API (reader, s1)

Source: `work/spec.md` (sha256 4d7074e1d3f37449632ffd4e917a4ec8f5c33a35d3b690445ae17cade4f3ef99).
Twist is NOT in this file: it arrives later via `/twist` and is re-answered at G2.

## R — requirements (spec line in brackets)

- R1 `POST /auth/register` body `{email, password, name}` → `201 {user: {id, email, name, created_at}}`, never the password hash. Duplicate email → `409`. Invalid input → `400`. Password minimum 8 characters; name required; email unique. [§3]
- R2 `POST /auth/login` body `{email, password}` → `200 {token}` (JWT bearer, HS256). Wrong email or wrong password → `401` with the same error and message in both cases. [§3]
- R3 `POST /classes` (auth) body `{title, description, capacity, starts_at, duration_minutes, price_cents}` → `201` with the created class. Title required; capacity integer ≥ 1; `starts_at` must be in the future; `duration_minutes` 15–180; `price_cents` integer ≥ 0. [§4.2]
- R4 `GET /classes` (public) `?page` (default 1), `?limit` (default 20, max 100), `?date=YYYY-MM-DD`. Sorted by `starts_at` ascending. Response `{items, page, limit, total}`. Invalid `page` / `limit` / `date` → `400`. [§4.3]
- R5 `GET /classes/:id` (public) → `200` with the class, plus `confirmed_count` (CONFIRMED bookings) and `spots_left` (`capacity - confirmed_count`). Unknown id → `404`. Malformed uuid → `400`. [§4.4]
- R6 `POST /classes/:id/book` (auth) → `201 {booking}` with status `CONFIRMED`. Checks in this order: (1) class does not exist → `404`; (2) class already started (`starts_at <= now`) → `422` (`CLASS_STARTED`); (3) class full (`confirmed_count >= capacity`) → `409` (`CLASS_FULL`); (4) user already has a CONFIRMED booking for this class → `409` (`ALREADY_BOOKED`). [§4.5]
- R7 `GET /bookings` (auth) only the caller's own bookings. `?page`, `?limit` (same defaults/limits as R4), `?status=CONFIRMED|CANCELLED`. Sorted by `created_at` descending. Response `{items, page, limit, total}`. [§4.6]
- R8 `GET /bookings/:id` (auth) → `200` with the booking. A booking belonging to another user → `404` (same as unknown, never `403`). Unknown id → `404`. Malformed uuid → `400`. [§4.7]
- R9 `DELETE /bookings/:id` (auth) → `200 {booking}` with status `CANCELLED` and `cancelled_at` set. Another user's booking → `404`; already cancelled → `409` (`ALREADY_CANCELLED`); class already started → `409` (`CLASS_STARTED`). [§4.8]
- R10 Error shape flat, everywhere: `{"error": "<CODE>", "message": "<human-readable>"}`. `400` VALIDATION, `401` UNAUTHENTICATED, `404` NOT_FOUND, `409` CONFLICT / CLASS_FULL / ALREADY_BOOKED / ALREADY_CANCELLED, `422` CLASS_STARTED. Unknown route → `404`. Body always JSON, never HTML. [§5]
- R11 Auth: all `/bookings` endpoints and `POST /classes` require a bearer token; missing or invalid token → `401`. `GET /classes` and `GET /classes/:id` are public. `GET /health` → `200 {status: "ok"}`, no auth. [§3, §4.1]
- R12 Invariant: confirmed bookings for a class never exceed its capacity. The capacity check must be atomic (one conditional write); a race must never overbook. [§6.1]
- R13 Invariant: a user has at most one CONFIRMED booking per class. [§6.2]
- R14 Invariant: a cancelled booking frees its spot; capacity counts CONFIRMED bookings only. [§6.3]
- R15 Invariant: a class cannot be booked once it has started; a booking cannot be cancelled once its class has started. [§6.4, §6.5]
- R16 Invariant: booking responses never expose another user's data. [§6.6]
- R17 Concurrency: 50 parallel `POST /classes/:id/book` calls for the last seat of a class with capacity 1 → exactly 1 succeeds with `201`, the other 49 get `409` (`CLASS_FULL`), final `confirmed_count` is 1. [§7]
- R18 Latency: sustained p95 < 300 ms; spike p95 < 1 s (measured by the harness at G3). [§7]
- R19 The API starts with an empty database. Tests create their own classes through `POST /classes`. No seed endpoint. [§7]
- R20 Stack: Fastify + TypeScript + PostgreSQL 16, as the harness scaffold defines. The app starts with `docker compose up` only, on port 8080, with no `.env` file. (Simulation deviation: native run — Node directly + local PostgreSQL 16, same port 8080, same default `DATABASE_URL`.) [§8]

## R — twist 1 (G2; source `work/twist-1.md`)

- R21 `POST /classes/:id/waitlist` (auth) → `201 {entry: {id, user_id, class_id, position, created_at}}`, positions 1, 2, 3, … in join order. Checks in this order: (1) class does not exist → `404`; (2) class already started → `422` (`CLASS_STARTED`); (3) a spot is free → `409` (`SPOT_AVAILABLE`); (4) user already on this class's waitlist → `409` (`ALREADY_WAITLISTED`). [twist §1.1]
- R22 `GET /classes/:id/waitlist` (auth) → `200 {items, page, limit, total}`, ordered by `position` ascending, same pagination defaults/limits as R4. Unknown class → `404`. [twist §1.2]
- R23 `DELETE /classes/:id/waitlist` (auth) → `200`; the caller is not on the waitlist → `404`. After a removal the remaining entries compact (positions 1, 2, 3, … with no gaps). [twist §1.3]
- R24 Auto-promotion: cancelling a booking with a non-empty waitlist removes the earliest waitlisted entry and creates a CONFIRMED booking for that user, in the same transaction; the remaining entries compact; the freed spot goes to the waitlist, not to a new `/book` call. Empty waitlist → the spot just frees. [twist §1.4]
- R25 Cancellation window: a booking can only be cancelled up to 60 minutes before `starts_at`; cancelling within 60 minutes of `starts_at` (or after the class started) → `409` (`CANCELLATION_CLOSED`). Everything else about cancellation is unchanged. [twist §2]

## A — ambiguities (planner decides at G1, recorded in DECISIONS)

- A1 JWT expiry is not stated (HS256 only). Planner to pick an expiry and record it.
- A2 `starts_at` format/timezone is not stated. Assumed: ISO 8601, UTC.
- A3 `description` on class create: rules require `title` only, so `description` is assumed optional.
- A4 `GET /classes`: past classes included or only upcoming? Not stated; assumed all, sorted by `starts_at` ascending.
- A5 `GET /bookings ?status=<other>`: not stated; assumed `400` (validation).
- A6 `page`/`limit` non-integer, zero or negative: not stated; assumed `400` (validation).
- A7 `?date` filter timezone: not stated; assumed UTC date of `starts_at`.
- A8 Password hashing algorithm is not stated → argon2 per core default (`09-security.md`).
- A9 Duplicate-email `409` code: spec says `409`; code assumed `CONFLICT` per §5.
- A10 `GET /classes/:id` with zero bookings: `confirmed_count` 0, `spots_left` = capacity (follows from the formula).

## Signals (cards)

- C1 identity: users, Bearer JWT, ownership (bookings are per-user; not-yours → 404).
- C2 contention: class capacity, atomic conditional write on book, 50-way race.
- C3 state/time: booking states CONFIRMED/CANCELLED, `starts_at` cutoffs for book and cancel.
- C4 collections: pagination (`page`/`limit`), filters (`date`, `status`), sorting.

## QUESTIONS overrides (Part B — one line each)

- Q1 browser/CORS: silent → default, no CORS, no helmet (pure API).
- Q2 static page / websocket / scheduled job: silent → default, HTTP JSON API only.
- Q3 auth: spec says "JWT bearer, HS256" (§3), password minimum 8, email unique → override: `Authorization: Bearer`, HS256 JWT, password ≥ 8; no roles.
- Q4 not yours: spec says another user's booking → `404` (§4.7, §4.8), unknown route → `404` (§5) → override, matches default.
- Q5 error shape/order: spec says flat `{"error", "message"}` (§5) and book order 404 → 422 → 409 (§4.5) → override.
- Q6 ids/paths: spec says uuid ids, no `/api` prefix, malformed uuid → `400` → override.
- Q7 money: spec says `price_cents` integer ≥ 0 (§4.2) → override, integer cents.
- Q8 time: spec says `starts_at` must be in the future (§4.2); started → `422` on book (§4.5), `409` on cancel (§4.8); timezone assumed UTC (A2) → override.
- Q9 lists: spec says `page` default 1, `limit` default 20 max 100, `date` filter, sort `starts_at` asc / `created_at` desc (§4.3, §4.6) → override.
- Q10 contention: spec says one conditional write (§6.1) and 50 parallel → 1×`201` + 49×`409` (§7); no Idempotency-Key in the spec → override.
- Q11 state machine: spec says CONFIRMED → CANCELLED only; already cancelled → `409` `ALREADY_CANCELLED`; class started → `409` `CLASS_STARTED` (§4.8) → override.
- Q12 file upload: silent → default, no upload.
- Q13 external API / webhook: silent → default, none.
- Q14 limits: spec says latency sustained p95 < 300 ms, spike p95 < 1 s (§7) → override for latency; body size / rate limit silent → CAPACITY §3 defaults.
- Q15 config/secrets: spec says `docker compose up` only, port 8080, no `.env` (§8); empty DB at start (§7) → override; JWT secret not stated → random per start (default).
- Q16 delete/data: spec says `DELETE /bookings/:id` is a soft cancel (status `CANCELLED` + `cancelled_at`), not a hard delete (§4.8) → override.

## QUESTIONS re-answered against twist 1 (G2)

- Q3 auth: unchanged — the twist marks all three waitlist endpoints "(auth)" → Bearer, same as the other protected routes.
- Q5 error shape/order: new codes `SPOT_AVAILABLE`, `ALREADY_WAITLISTED`, `CANCELLATION_CLOSED` (all 409, flat shape); waitlist rule order 404 → 422 → 409 → 409 (twist §1.1); cancel's started check is replaced by the window check (R25) → override.
- Q6 ids/paths: waitlist routes take the same class uuid; malformed uuid → 400, unknown class → 404, same as the other id routes → override.
- Q8 time: cancel cutoff moves from `starts_at` to `starts_at − 60 min` (R25); book keeps `starts_at` → 422. Boundary (D-T4): at exactly 60:00 before start, cancel is still allowed → override.
- Q9 lists: `GET /classes/:id/waitlist` uses the same pagination (`page` default 1, `limit` default 20 max 100) and sorts by `position` asc (twist §1.2) → override.
- Q10 contention: waitlist joins serialize on the class-row lock (D-T5); promotion is atomic inside the cancel transaction (D-T6) → override.
- Q11 state machine: waitlist entry lifecycle is join → promoted / removed; a waitlisted user holds no CONFIRMED booking for that class (D-T1); cancel window change (R25) → override.
- All other Q answers unchanged (Q1, Q2, Q4, Q7, Q12–Q15).
