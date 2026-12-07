import Database from "better-sqlite3";

const dbPath = process.env.DB_PATH || "bpdiary.db";
export const db = new Database(dbPath);
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS readings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  systolic INTEGER NOT NULL,
  diastolic INTEGER NOT NULL,
  pulse INTEGER NOT NULL,
  measured_at TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_readings_user ON readings(user_id, measured_at);
`);

// All statements are prepared with bound parameters; no SQL string building.
export const q = {
  insertUser: db.prepare("INSERT INTO users (email, password_hash) VALUES (?, ?)"),
  userByEmail: db.prepare("SELECT id, password_hash FROM users WHERE email = ?"),

  insertSession: db.prepare("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)"),
  sessionUser: db.prepare(
    "SELECT s.user_id AS userId, u.email AS email FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ?"
  ),
  deleteSession: db.prepare("DELETE FROM sessions WHERE token_hash = ?"),
  deleteExpiredSessions: db.prepare("DELETE FROM sessions WHERE expires_at <= ?"),

  insertReading: db.prepare(
    "INSERT INTO readings (user_id, systolic, diastolic, pulse, measured_at, note) VALUES (?, ?, ?, ?, ?, ?)"
  ),
  readingById: db.prepare(
    "SELECT id, systolic, diastolic, pulse, measured_at AS measuredAt, note FROM readings WHERE id = ? AND user_id = ?"
  ),
  listReadings: db.prepare(
    "SELECT id, systolic, diastolic, pulse, measured_at AS measuredAt, note FROM readings WHERE user_id = ? ORDER BY measured_at DESC, id DESC"
  ),
  searchReadings: db.prepare(
    "SELECT id, systolic, diastolic, pulse, measured_at AS measuredAt, note FROM readings WHERE user_id = ? AND note LIKE ? ESCAPE '\\' ORDER BY measured_at DESC, id DESC"
  ),
  latestReading: db.prepare(
    "SELECT id, systolic, diastolic, pulse, measured_at AS measuredAt, note FROM readings WHERE user_id = ? ORDER BY measured_at DESC, id DESC LIMIT 1"
  ),
  deleteReading: db.prepare("DELETE FROM readings WHERE id = ? AND user_id = ?"),
};
