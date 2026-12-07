import Database from "better-sqlite3";

const dbPath = process.env.DB_PATH || "bpdiary.db";
export const db = new Database(dbPath);

db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  email         TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  created_at    TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS readings (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  systolic    INTEGER NOT NULL,
  diastolic   INTEGER NOT NULL,
  pulse       INTEGER NOT NULL,
  measured_at TEXT NOT NULL,
  note        TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_readings_user ON readings(user_id, measured_at);
`);

export interface UserRow {
  id: number;
  email: string;
  password_hash: string;
}

export interface ReadingRow {
  id: number;
  systolic: number;
  diastolic: number;
  pulse: number;
  measured_at: string;
  note: string;
}

// All queries are prepared statements with bound parameters.
export const q = {
  insertUser: db.prepare<[string, string, string]>(
    "INSERT INTO users (email, password_hash, created_at) VALUES (?, ?, ?)"
  ),
  userByEmail: db.prepare<[string], UserRow>(
    "SELECT id, email, password_hash FROM users WHERE email = ?"
  ),
  userById: db.prepare<[number], { id: number; email: string }>(
    "SELECT id, email FROM users WHERE id = ?"
  ),

  insertSession: db.prepare<[string, number, number]>(
    "INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)"
  ),
  sessionByHash: db.prepare<[string, number], { user_id: number }>(
    "SELECT user_id FROM sessions WHERE token_hash = ? AND expires_at > ?"
  ),
  deleteSession: db.prepare<[string]>("DELETE FROM sessions WHERE token_hash = ?"),
  deleteExpiredSessions: db.prepare<[number]>("DELETE FROM sessions WHERE expires_at <= ?"),

  insertReading: db.prepare<[number, number, number, number, string, string]>(
    "INSERT INTO readings (user_id, systolic, diastolic, pulse, measured_at, note) VALUES (?, ?, ?, ?, ?, ?)"
  ),
  readingById: db.prepare<[number, number], ReadingRow>(
    "SELECT id, systolic, diastolic, pulse, measured_at, note FROM readings WHERE id = ? AND user_id = ?"
  ),
  listReadings: db.prepare<[number], ReadingRow>(
    "SELECT id, systolic, diastolic, pulse, measured_at, note FROM readings WHERE user_id = ? ORDER BY measured_at DESC, id DESC"
  ),
  searchReadings: db.prepare<[number, string], ReadingRow>(
    "SELECT id, systolic, diastolic, pulse, measured_at, note FROM readings WHERE user_id = ? AND note LIKE ? ESCAPE '\\' ORDER BY measured_at DESC, id DESC"
  ),
  latestReading: db.prepare<[number], ReadingRow>(
    "SELECT id, systolic, diastolic, pulse, measured_at, note FROM readings WHERE user_id = ? ORDER BY measured_at DESC, id DESC LIMIT 1"
  ),
  deleteReading: db.prepare<[number, number]>(
    "DELETE FROM readings WHERE id = ? AND user_id = ?"
  ),
};
