-- 001_init: base migration. Tables arrive with their jobs
-- (002 users, 003 classes, 004 bookings).
CREATE EXTENSION IF NOT EXISTS pgcrypto;
