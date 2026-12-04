CREATE TABLE IF NOT EXISTS bookings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users (id),
  class_id UUID NOT NULL REFERENCES classes (id),
  status TEXT NOT NULL CHECK (status IN ('CONFIRMED', 'CANCELLED')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
-- Max 1 CONFIRMED booking per user/class (I2). CANCELLED rows do not count.
CREATE UNIQUE INDEX IF NOT EXISTS bookings_one_confirmed ON bookings (user_id, class_id) WHERE status = 'CONFIRMED';
CREATE INDEX IF NOT EXISTS bookings_class_id ON bookings (class_id);
CREATE INDEX IF NOT EXISTS bookings_user_id ON bookings (user_id);
