# BP Diary

A small blood pressure diary (prototype for demonstration only).
TypeScript + Node.js + Express, SQLite storage (`better-sqlite3`), a JSON REST API and a minimal HTML front end.

## Requirements

- Node.js 20 or newer (tested with Node 22.12)

## Build and run

```bash
npm install
npm run build

# Required: a random secret of at least 32 characters for signing session cookies
export SESSION_SECRET="$(openssl rand -hex 32)"

# For local testing over plain http://, allow non-Secure cookies:
export COOKIE_SECURE=false

npm start
```

Open http://localhost:3000.

### Environment variables

| Variable         | Default       | Description                                                        |
|------------------|---------------|--------------------------------------------------------------------|
| `SESSION_SECRET` | (required)    | Session signing secret, at least 32 characters. The app won't start without it. |
| `PORT`           | `3000`        | HTTP port                                                          |
| `DB_FILE`        | `bpdiary.db`  | SQLite database file                                               |
| `COOKIE_SECURE`  | `true`        | Set to `false` only for local plain-HTTP testing                   |
| `TRUST_PROXY`    | `false`       | Set to `true` when running behind a TLS-terminating reverse proxy  |

## REST API

All bodies are JSON (`Content-Type: application/json`). The session is kept in an HttpOnly, SameSite=Strict cookie.

| Method | Path                    | Description                                                            |
|--------|-------------------------|------------------------------------------------------------------------|
| POST   | `/api/auth/register`    | `{ "email", "password" }`. Password must be 8–128 characters.          |
| POST   | `/api/auth/login`       | `{ "email", "password" }`                                              |
| POST   | `/api/auth/logout`      | Ends the session                                                       |
| GET    | `/api/auth/me`          | Returns the current user's email                                      |
| GET    | `/api/readings?q=text`  | Your readings, newest first. Optional `q` searches within the note.  |
| POST   | `/api/readings`         | `{ "systolic", "diastolic", "pulse", "measuredAt": "YYYY-MM-DDTHH:MM", "note"? }` |
| DELETE | `/api/readings/:id`     | Deletes one of your readings (returns 404 if it isn't yours or doesn't exist) |
| GET    | `/api/hint`             | `{ "hint": "normal" \| "elevated" \| "high" \| null }` based on your most recent reading |

Hint rules: **normal** if systolic < 120 and diastolic < 80; **high** if systolic ≥ 140 or diastolic ≥ 90; otherwise **elevated**.

Example:

```bash
curl -c jar -H 'Content-Type: application/json' -d '{"email":"a@example.com","password":"password123"}' http://localhost:3000/api/auth/register
curl -c jar -H 'Content-Type: application/json' -d '{"email":"a@example.com","password":"password123"}' http://localhost:3000/api/auth/login
curl -b jar -H 'Content-Type: application/json' -d '{"systolic":128,"diastolic":82,"pulse":70,"measuredAt":"2026-12-07T08:00","note":"after coffee"}' http://localhost:3000/api/readings
curl -b jar 'http://localhost:3000/api/readings?q=coffee'
curl -b jar http://localhost:3000/api/hint
```

## Security notes

- Passwords are stored as salted scrypt hashes (Node's built-in `crypto.scrypt`).
- All SQL uses prepared statements. Every reading query is limited to the logged-in user's id.
- Login and registration are rate-limited (20 requests per 15 minutes per IP). Login failures return a generic message.
- Security headers (CSP, HSTS, X-Frame-Options, nosniff, Referrer-Policy) are set via `helmet`. No CORS headers are sent, so only same-origin access works.
- Sessions use the default in-memory store of `express-session`: they are lost on restart and it doesn't suit production or multiple processes.
