-- Twist 1 (TW1): waitlist entries (R21–R24).
-- Positions are 1, 2, 3, … in join order, contiguous, no gaps.
-- The (class_id, position) unique constraint is DEFERRABLE INITIALLY DEFERRED:
-- compaction (UPDATE position = position - 1) shifts several rows at once, and
-- PostgreSQL checks an immediate unique constraint per row, so a naive shift
-- can throw 23505 mid-statement depending on visit order. Deferred, the
-- constraint is checked at COMMIT, when the state is consistent again
-- (arch-review-G2 finding 5). The (class_id, user_id) constraint has no
-- shifting, so it stays immediate.
CREATE TABLE IF NOT EXISTS waitlist (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users (id),
  class_id UUID NOT NULL REFERENCES classes (id),
  position INT NOT NULL CHECK (position >= 1),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT waitlist_class_user_uniq UNIQUE (class_id, user_id),
  CONSTRAINT waitlist_class_position_uniq UNIQUE (class_id, position) DEFERRABLE INITIALLY DEFERRED
);
CREATE INDEX IF NOT EXISTS waitlist_class_position_idx ON waitlist (class_id, position);
