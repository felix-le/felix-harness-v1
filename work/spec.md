# Test Spec — FitClass Booking API (rehearsal for harness 2.0.0)

Rehearsal spec only — not the real event spec. Written to test the new harness (v2.0.0) end to end: auth, contention, state, pagination, and a mid-day twist (see `harness-v2-test-twist.md`).

## 1. Overview

FitClass is a booking API for gym classes. Users register, log in, browse classes, book spots, and manage their bookings. There is no real payment: a booking confirms immediately.

## 2. Entities

**User**
- `id` (uuid), `email` (unique), `password_hash`, `name`, `created_at`

**Class**
- `id` (uuid), `title`, `description`, `capacity` (integer, >= 1), `starts_at` (timestamp), `duration_minutes` (15–180), `price_cents` (integer, >= 0), `created_at`

**Booking**
- `id` (uuid), `user_id`, `class_id`, `status` (`CONFIRMED` | `CANCELLED`), `created_at`, `cancelled_at` (null unless cancelled)

## 3. Auth

- `POST /auth/register` — body `{email, password, name}`. Email must be unique; password minimum 8 characters; name required. Success: `201 {user: {id, email, name, created_at}}` (never return the password hash). Duplicate email → `409`. Invalid input → `400`.
- `POST /auth/login` — body `{email, password}`. Success: `200 {token}` (JWT bearer, HS256). Wrong email or wrong password → `401` with the same error and message in both cases.
- All `/bookings` endpoints and `POST /classes` require a bearer token. Missing or invalid token → `401`. `GET /classes` and `GET /classes/:id` are public.

## 4. Endpoints

### 4.1 `GET /health`
- `200 {status: "ok"}`. No auth.

### 4.2 `POST /classes` (auth)
- Body `{title, description, capacity, starts_at, duration_minutes, price_cents}`.
- Rules: `title` required; `capacity` integer >= 1; `starts_at` must be in the future; `duration_minutes` 15–180; `price_cents` integer >= 0.
- Success: `201` with the created class.

### 4.3 `GET /classes` (public)
- Query: `?page` (default 1), `?limit` (default 20, max 100), `?date=YYYY-MM-DD` (classes starting on that date).
- Sorted by `starts_at` ascending. Response `{items: [...], page, limit, total}`.
- Invalid `page` / `limit` / `date` → `400`.

### 4.4 `GET /classes/:id` (public)
- `200` with the class, plus `confirmed_count` (number of CONFIRMED bookings) and `spots_left` (`capacity - confirmed_count`).
- Unknown id → `404`. Malformed uuid → `400`.

### 4.5 `POST /classes/:id/book` (auth)
- Creates a booking with status `CONFIRMED`. Success: `201 {booking}`.
- Rules, in this order:
  1. Class does not exist → `404`.
  2. Class already started (`starts_at <= now`) → `422` (`CLASS_STARTED`).
  3. Class is full (`confirmed_count >= capacity`) → `409` (`CLASS_FULL`).
  4. The user already has a CONFIRMED booking for this class → `409` (`ALREADY_BOOKED`).

### 4.6 `GET /bookings` (auth)
- Only the caller's own bookings. Query: `?page`, `?limit` (same defaults/limits as 4.3), `?status=CONFIRMED|CANCELLED`.
- Sorted by `created_at` descending. Response `{items: [...], page, limit, total}`.

### 4.7 `GET /bookings/:id` (auth)
- `200` with the booking. A booking belonging to another user → `404` (same as unknown, never `403`).
- Unknown id → `404`. Malformed uuid → `400`.

### 4.8 `DELETE /bookings/:id` (auth)
- Cancels the caller's own booking. Success: `200 {booking}` with status `CANCELLED` and `cancelled_at` set.
- Rules: another user's booking → `404`; already cancelled → `409` (`ALREADY_CANCELLED`); class already started → `409` (`CLASS_STARTED`).

## 5. Validation and errors

- Error shape (flat, everywhere): `{"error": "<CODE>", "message": "<human-readable>"}`.
- `400` — validation (bad input, bad pagination, malformed uuid, malformed JSON). Code: `VALIDATION`.
- `401` — missing or invalid token. Code: `UNAUTHENTICATED`.
- `404` — unknown id, or a resource belonging to another user. Code: `NOT_FOUND`.
- `409` — conflict (duplicate email, class full, already booked, already cancelled). Codes: `CONFLICT`, `CLASS_FULL`, `ALREADY_BOOKED`, `ALREADY_CANCELLED`.
- `422` — class already started. Code: `CLASS_STARTED`.
- Unknown route → `404`. The response body is always JSON, never HTML.

## 6. Business rules and invariants

1. Confirmed bookings for a class never exceed its capacity. The capacity check must be atomic (one conditional write); a race must never overbook.
2. A user has at most one CONFIRMED booking per class.
3. A cancelled booking frees its spot: capacity counts CONFIRMED bookings only.
4. A class cannot be booked once it has started.
5. A booking cannot be cancelled once its class has started.
6. Booking responses never expose another user's data.

## 7. Non-functional

- Sustained p95 latency < 300 ms; spike p95 < 1 s (measured by the harness at G3).
- Concurrency: 50 parallel `POST /classes/:id/book` calls for the last seat of a class with capacity 1 → exactly 1 succeeds with `201`, the other 49 get `409` (`CLASS_FULL`), and the final `confirmed_count` is 1.
- The API starts with an empty database. Tests create their own classes through `POST /classes`. No seed endpoint.

## 8. Stack

Fastify + TypeScript + PostgreSQL 16, as the harness scaffold defines. The app starts with `docker compose up` only, on port 8080, with no `.env` file.
