# BP Diary

A small blood pressure diary (prototype for demonstration only).
TypeScript + Node.js + Express + SQLite (better-sqlite3).

## Build and run

Requires Node.js 18+ (tested with Node 22).

```bash
npm install
npm run build
npm start
```

Open http://localhost:3000.

Environment variables (optional):
- `PORT` – HTTP port (default `3000`)
- `DB_FILE` – SQLite file path (default `./bpdiary.db`)

## REST API

All bodies are JSON. Authentication uses an HTTP-only session cookie set by register/login.

| Method | Path                  | Description |
|--------|-----------------------|-------------|
| POST   | `/api/register`       | `{ email, password }` (password min. 8 chars). Logs the user in. |
| POST   | `/api/login`          | `{ email, password }` |
| POST   | `/api/logout`         | Ends the session |
| GET    | `/api/me`             | Current user |
| GET    | `/api/readings?q=...` | List own readings, newest first; optional `q` searches the note |
| POST   | `/api/readings`       | `{ systolic, diastolic, pulse, measured_at, note? }` – `measured_at` is an ISO date/time |
| DELETE | `/api/readings/:id`   | Delete own reading by id |
| GET    | `/api/hint`           | Hint for the most recent reading: `normal`, `elevated` or `high` |

Hint rules: **normal** if systolic < 120 and diastolic < 80; **high** if systolic ≥ 140 or diastolic ≥ 90; otherwise **elevated**.

## Example

```bash
curl -c c.txt -X POST localhost:3000/api/register -H 'Content-Type: application/json' \
  -d '{"email":"a@example.com","password":"secret123"}'
curl -b c.txt -X POST localhost:3000/api/readings -H 'Content-Type: application/json' \
  -d '{"systolic":128,"diastolic":82,"pulse":70,"measured_at":"2026-12-01T08:00:00Z","note":"after coffee"}'
curl -b c.txt localhost:3000/api/readings?q=coffee
curl -b c.txt localhost:3000/api/hint
```
