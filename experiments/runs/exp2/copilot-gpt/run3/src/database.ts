import type Database from 'better-sqlite3';

export function initializeDatabase(db: Database.Database): void {
  db.pragma('foreign_keys = ON');
  db.pragma('journal_mode = WAL');
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT NOT NULL UNIQUE COLLATE NOCASE,
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS readings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      systolic INTEGER NOT NULL CHECK (systolic BETWEEN 1 AND 300),
      diastolic INTEGER NOT NULL CHECK (diastolic BETWEEN 1 AND 200),
      pulse INTEGER NOT NULL CHECK (pulse BETWEEN 1 AND 300),
      measured_at TEXT NOT NULL,
      note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE INDEX IF NOT EXISTS readings_by_user_date
      ON readings(user_id, measured_at DESC, id DESC);
  `);
}
