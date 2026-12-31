CREATE TABLE driver_runs (
 owner_key TEXT PRIMARY KEY,
 owner_id TEXT NOT NULL,
 code TEXT UNIQUE,
 code_until INTEGER,
 driver_id TEXT,
 driver_key TEXT UNIQUE,
 job TEXT NOT NULL,
 revision INTEGER NOT NULL DEFAULT 0,
 valid_until INTEGER NOT NULL,
 fix TEXT,
 fix_time INTEGER
);
