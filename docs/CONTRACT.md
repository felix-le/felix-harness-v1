# Contract

Approved at G1 (and G2 for twist changes). Source of truth for maker and breaker tests.

Error body for every error: `{ "error": "<CODE>", "message": "<text>" }` (flat — the spec's shape, §5).
Check order: 401 → 400 → 404 → 409 / 422. Inside `POST /classes/:id/book`, after auth and validation, the spec's own order applies: 404 (unknown class) → 422 `CLASS_STARTED` → 409 `CLASS_FULL` → 409 `ALREADY_BOOKED` (§4.5). Oversize body without a token → 401 wins (D8).

## Endpoints
| Method | Path | Auth | Request | Success | Errors (status → code) |
|---|---|---|---|---|---|
| GET | `/health` | none | — | 200 `{status: "ok"}` | — |
| POST | `/auth/register` | none | `{email, password, name}` | 201 `{user: {id, email, name, created_at}}`, never `password_hash` | 400 → VALIDATION; 409 → CONFLICT (duplicate email) |
| POST | `/auth/login` | none | `{email, password}` | 200 `{token}` (JWT HS256 Bearer, expiry 24h — D1) | 400 → VALIDATION; 401 → UNAUTHENTICATED (same error+message for wrong email and wrong password) |
| POST | `/classes` | Bearer | `{title, description, capacity, starts_at, duration_minutes, price_cents}` | 201 class object | 401 → UNAUTHENTICATED; 400 → VALIDATION |
| GET | `/classes` | none | `?page` (default 1), `?limit` (default 20, max 100), `?date=YYYY-MM-DD` | 200 `{items, page, limit, total}`, sorted `starts_at` asc | 400 → VALIDATION |
| GET | `/classes/:id` | none | uuid | 200 class + `confirmed_count` + `spots_left` | 400 → VALIDATION (malformed uuid); 404 → NOT_FOUND |
| POST | `/classes/:id/book` | Bearer | — | 201 the booking entity (spec §2, flat: `{id, user_id, class_id, status, created_at, cancelled_at}`) with status `CONFIRMED` | 401 → UNAUTHENTICATED; 400 → VALIDATION; 404 → NOT_FOUND; 422 → CLASS_STARTED; 409 → CLASS_FULL / ALREADY_BOOKED |
| POST | `/classes/:id/waitlist` | Bearer | — | 201 `{entry: {id, user_id, class_id, position, created_at}}`, positions 1, 2, 3… in join order | 401 → UNAUTHENTICATED; 400 → VALIDATION; 404 → NOT_FOUND; 422 → CLASS_STARTED; 409 → SPOT_AVAILABLE / ALREADY_WAITLISTED / ALREADY_BOOKED (D-T1) |
| GET | `/classes/:id/waitlist` | Bearer | `?page`, `?limit` | 200 `{items, page, limit, total}`, ordered `position` asc | 401 → UNAUTHENTICATED; 400 → VALIDATION; 404 → NOT_FOUND |
| DELETE | `/classes/:id/waitlist` | Bearer | — | 200 `{entry: <removed entry>}` (D-T3); remaining entries compact | 401 → UNAUTHENTICATED; 400 → VALIDATION; 404 → NOT_FOUND (unknown class or not on the waitlist) |
| GET | `/bookings` | Bearer | `?page`, `?limit`, `?status=CONFIRMED\|CANCELLED` | 200 `{items, page, limit, total}`, own bookings only, sorted `created_at` desc | 401 → UNAUTHENTICATED; 400 → VALIDATION |
| GET | `/bookings/:id` | Bearer | uuid | 200 the booking entity (spec §2, flat) | 401 → UNAUTHENTICATED; 400 → VALIDATION; 404 → NOT_FOUND (unknown or not yours, never 403) |
| DELETE | `/bookings/:id` | Bearer | uuid | 200 the booking entity (spec §2, flat) with status `CANCELLED` + `cancelled_at` | 401 → UNAUTHENTICATED; 400 → VALIDATION; 404 → NOT_FOUND; 409 → ALREADY_CANCELLED / CANCELLATION_CLOSED (twist §2 supersedes the old `CLASS_STARTED` for cancel) |

Unknown route → 404 `NOT_FOUND`, JSON body, never HTML. Unknown body fields are ignored, never stored. Response fields are exactly the fields the spec lists; add none.

Non-spec statuses (framework only, never in the spec's list): 413/415 → `VALIDATION`, 500 → `INTERNAL`, 503 → `SERVICE_UNAVAILABLE`.

## Ambiguities resolved
| Id | Question | Decision | Gate |
|---|---|---|---|
| A1 | JWT expiry | 24h | G1 |
| A2 | `starts_at` format/timezone | ISO 8601, UTC; comparisons use DB `now()` | G1 |
| A3 | `description` required? | Optional | G1 |
| A4 | Past classes in `GET /classes`? | Included | G1 |
| A5 | `?status=<other>` | 400 | G1 |
| A6 | Bad `page`/`limit` | 400 | G1 |
| A7 | `?date` timezone | UTC date of `starts_at` | G1 |
| A8 | Password hashing | argon2id, core default params | G1 |
| A9 | Duplicate-email 409 code | `CONFLICT` | G1 |
| A10 | Class with zero bookings | `confirmed_count` 0, `spots_left` = capacity | G1 |
| A11 | Waitlist join by a user who already holds a CONFIRMED booking for the class (twist rule order is silent) | 409 `ALREADY_BOOKED` (D-T1) — 5th check, after the twist's stated 4, preserving twist §3 | G2 |
| A12 | `GET /classes/:id/waitlist` visibility (own entries only, or all?) | All entries, any authenticated user (D-T2) — twist §1.2 has no own-only qualifier, unlike `GET /bookings` | G2 |
| A13 | `DELETE /classes/:id/waitlist` success body (twist states only "200") | `200 {entry: <removed entry>}` (D-T3) — mirrors the POST shape | G2 |
| A14 | Cancel at exactly 60:00 before `starts_at` | Allowed (D-T4) — "up to 60 minutes before" is the last allowed moment; closed iff remaining time < 60 min | G2 |
