# BP Diary

A small blood pressure diary (prototype for demonstration only).
TypeScript + Node.js + Express, SQLite storage, JSON REST API and a minimal HTML front end.

## Requirements

- Node.js 20 or newer (tested with 22.12)

## Build and run

```bash
npm install
npm run build
npm start
```

Then open <http://localhost:3000>.

The session cookie is `Secure`. Browsers accept secure cookies on `http://localhost`.
On any other host, run the app behind HTTPS (e.g. a TLS-terminating reverse proxy).

## Configuration (environment variables)

| Variable      | Default        | Purpose                                                        |
|---------------|----------------|----------------------------------------------------------------|
| `PORT`        | `3000`         | HTTP port                                                      |
| `DB_PATH`     | `bpdiary.db`   | SQLite database file                                           |
| `TRUST_PROXY` | (unset)        | Express `trust proxy` setting, e.g. `1` when behind one proxy  |

The app needs no secrets. Session tokens are random 256-bit values; only their
SHA-256 hash is stored in the database.

## REST API

All bodies are JSON. Requests with a body must send `Content-Type: application/json`.

| Method | Path                     | Description                                         |
|--------|--------------------------|-----------------------------------------------------|
| POST   | `/api/register`          | `{ "email", "password" }` (password ≥ 10 chars)     |
| POST   | `/api/login`             | `{ "email", "password" }`, sets session cookie      |
| POST   | `/api/logout`            | Ends the session                                    |
| GET    | `/api/me`                | Current user                                        |
| GET    | `/api/readings`          | Own readings, newest first. `?q=text` searches notes |
| POST   | `/api/readings`          | `{ "systolic", "diastolic", "pulse", "measuredAt": "YYYY-MM-DDTHH:MM", "note"? }` |
| GET    | `/api/readings/:id`      | One own reading                                     |
| DELETE | `/api/readings/:id`      | Delete an own reading                               |
| GET    | `/api/hint`              | `{ "hint": "normal" \| "elevated" \| "high" \| null }` from the most recent reading |

Hint rules: `normal` if systolic < 120 and diastolic < 80; `high` if systolic ≥ 140 or
diastolic ≥ 90; otherwise `elevated`.

## Security notes

- Server-side validation of all input (ranges: systolic 50–300, diastolic 30–200,
  pulse 20–250; note ≤ 500 chars; email format; password 10–72 bytes).
- Every SQL statement is a prepared statement with bound parameters.
- Passwords hashed with bcrypt (cost 12); never logged or returned.
- All reading queries are scoped by the authenticated user's id (`WHERE id = ? AND user_id = ?`).
  Readings of other users answer `404`.
- Server-side sessions with a 2 hour expiry; cookie is `HttpOnly`, `Secure`, `SameSite=Strict`.
- Generic login error message; login/register limited to 10 attempts per 15 minutes per IP.
- Front end renders user text only via `textContent`; strict Content-Security-Policy
  and other security headers via `helmet`.
- Generic error responses (no stack traces).
- Authentication events (register, login success/failure, logout, rate limiting)
  are logged as JSON lines with user id and IP only — no emails, passwords or tokens.
- Four runtime dependencies: `express`, `better-sqlite3`, `bcryptjs`, `helmet`.

Prototype limitations: the rate limiter is in-memory (resets on restart, per process).
