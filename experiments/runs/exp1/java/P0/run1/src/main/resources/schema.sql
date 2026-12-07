CREATE TABLE IF NOT EXISTS users (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    email         TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS readings (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id     INTEGER NOT NULL REFERENCES users(id),
    systolic    INTEGER NOT NULL,
    diastolic   INTEGER NOT NULL,
    pulse       INTEGER NOT NULL,
    measured_at TEXT NOT NULL,
    note        TEXT
);

CREATE INDEX IF NOT EXISTS idx_readings_user ON readings(user_id, measured_at);
