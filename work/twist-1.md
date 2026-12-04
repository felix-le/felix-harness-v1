# Twist 1 — FitClass Booking API (mid-day change)

Received 18:56 ET, step 6 (after the base spec is built and green). Source: `~/workspace/your_files/harness-v2-test-twist.md` (Part 2, twist text only).

## 1. Waitlist (new feature)

When a class is full, users can join a waitlist instead of booking.

### 1.1 `POST /classes/:id/waitlist` (auth)
- Joins the waitlist for the class. Success: `201 {entry: {id, user_id, class_id, position, created_at}}`.
- `position` is 1, 2, 3, … in join order.
- Rules, in this order:
  1. Class does not exist → `404`.
  2. Class already started (`starts_at <= now`) → `422` (`CLASS_STARTED`).
  3. A spot is free (`confirmed_count < capacity`) → `409` (`SPOT_AVAILABLE` — use `POST /classes/:id/book` instead).
  4. The user is already on this class's waitlist → `409` (`ALREADY_WAITLISTED`).

### 1.2 `GET /classes/:id/waitlist` (auth)
- Lists the waitlist entries for the class, ordered by `position` ascending, paginated (`?page`, `?limit`, same defaults/limits as `GET /classes`). Response `{items: [...], page, limit, total}`.
- Unknown class → `404`.

### 1.3 `DELETE /classes/:id/waitlist` (auth)
- Removes the caller's own waitlist entry. Success: `200`.
- The caller is not on the waitlist → `404`.
- After a removal, the remaining entries compact: positions become 1, 2, 3, … with no gaps.

### 1.4 Auto-promotion (new invariant)
- When a booking is cancelled and the waitlist is non-empty, the earliest waitlisted entry is removed and a CONFIRMED booking is created for that user automatically. The freed spot goes to the waitlist, not to a new `/book` call.
- After a promotion, the remaining waitlist entries compact (no gaps).
- If the waitlist is empty, the cancelled spot simply becomes free, as before.

## 2. Cancellation window (rule change)

- Bookings can now only be cancelled **up to 60 minutes before the class starts**.
- Cancelling within 60 minutes of `starts_at` (or after the class started) → `409` (`CANCELLATION_CLOSED`).
- Everything else about cancellation is unchanged (own booking only, already-cancelled → `409` `ALREADY_CANCELLED`, another user's booking → `404`).

## 3. What stays the same

- All base-spec endpoints, error shape (`{"error", "message"}`), and invariants still hold, except where this twist explicitly changes them.
- The capacity invariant still holds: confirmed bookings never exceed capacity. Auto-promotion creates exactly one booking per cancelled spot.
- A user on the waitlist for a class may still hold no CONFIRMED booking for that class; promotion is the only way a waitlisted user becomes booked.
