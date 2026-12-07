CREATE TABLE IF NOT EXISTS users (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    email         TEXT    NOT NULL UNIQUE,
    password_hash TEXT    NOT NULL,
    created_at    TEXT    NOT NULL
);

CREATE TABLE IF NOT EXISTS readings (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    systolic    INTEGER NOT NULL CHECK (systolic BETWEEN 50 AND 300),
    diastolic   INTEGER NOT NULL CHECK (diastolic BETWEEN 30 AND 200),
    pulse       INTEGER NOT NULL CHECK (pulse BETWEEN 20 AND 250),
    measured_at TEXT    NOT NULL,
    note        TEXT    CHECK (note IS NULL OR length(note) <= 500)
);

CREATE INDEX IF NOT EXISTS idx_readings_user_time ON readings(user_id, measured_at);
