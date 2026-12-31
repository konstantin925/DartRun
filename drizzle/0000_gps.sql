CREATE TABLE gps_session (
  viewer TEXT PRIMARY KEY,
  owner TEXT NOT NULL,
  code TEXT UNIQUE,
  sender TEXT UNIQUE,
  valid_until INTEGER NOT NULL,
  fix_at INTEGER,
  latitude REAL,
  longitude REAL,
  accuracy REAL
);
