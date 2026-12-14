-- Cloudflare D1 Schema for کلینیک تخصصی سوگند
CREATE TABLE IF NOT EXISTS bookings (
  id TEXT PRIMARY KEY,
  treatment TEXT NOT NULL CHECK (treatment IN ('فشیال', 'درما پیلینگ', 'پاکسازی پوست')),
  year INTEGER NOT NULL CHECK (year >= 1400 AND year <= 1450),
  month INTEGER NOT NULL CHECK (month >= 1 AND month <= 12),
  day INTEGER NOT NULL CHECK (day >= 1 AND day <= 31),
  full_name TEXT NOT NULL,
  mobile TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'confirmed', 'completed', 'cancelled')),
  created_at TEXT NOT NULL,
  updated_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_bookings_created_at ON bookings (created_at DESC);

CREATE TABLE IF NOT EXISTS admin_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS auth_rate_limits (
  ip TEXT PRIMARY KEY,
  count INTEGER NOT NULL,
  reset_at INTEGER NOT NULL
);
