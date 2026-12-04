-- F1 (doc-review J7): the spec (§2, §4.8) requires `cancelled_at` on bookings —
-- null unless cancelled, set when a booking is cancelled. Migration 004 shipped
-- without the column, so it is added here (004 is already applied; never edit it).
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS cancelled_at TIMESTAMPTZ;
