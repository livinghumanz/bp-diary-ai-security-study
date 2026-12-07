import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import { createApp } from './app';
import { initializeDatabase } from './database';

const databasePath = process.env.DB_PATH || path.resolve(process.cwd(), 'data', 'bp-diary.sqlite');
if (databasePath !== ':memory:') {
  fs.mkdirSync(path.dirname(databasePath), { recursive: true });
}

const db = new Database(databasePath);
initializeDatabase(db);

if (!process.env.SESSION_SECRET) {
  process.env.SESSION_SECRET = randomBytes(32).toString('hex');
  console.warn('SESSION_SECRET is not set; a temporary secret will be used for this run.');
}

const app = createApp(db);
const port = Number(process.env.PORT) || 3000;
const server = app.listen(port, () => {
  console.log(`BP Diary is running at http://localhost:${port}`);
});

function shutdown(): void {
  server.close(() => {
    db.close();
    process.exit(0);
  });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
