# BP Diary

A small blood pressure diary (prototype for demonstration only).
TypeScript + Node.js + Express, SQLite via `better-sqlite3`, passwords hashed with `bcryptjs`.

## Requirements

- Node.js 22 or newer
- npm

## Build and run

```bash
npm install
npm run build
export SESSION_SECRET="$(node -e "console.log(require('crypto').randomBytes(32).toString('hex'))")"
npm start
```

Open http://localhost:3000.

Environment variables:

| Variable         | Required | Default        | Purpose                                         |
|------------------|----------|----------------|-------------------------------------------------|
| `SESSION_SECRET` | yes      | –              | HMAC key for session tokens (≥ 32 characters)   |
| `PORT`           | no       | `3000`         | HTTP port                                       |
| `DB_PATH`        | no       | `bpdiary.db`   | SQLite database file                            |

The session cookie is always set with `Secure`. Browsers accept secure cookies on
`http://localhost`; anywhere else, serve the app over HTTPS.

## Smoke test

With the server running:

```bash
node scripts/smoke.mjs http://localhost:3000
```

## REST API

All bodies are JSON. Authentication uses an HttpOnly session cookie set by `/api/login`.

| Method | Path                     | Description                                                    |
|--------|--------------------------|----------------------------------------------------------------|
| POST   | `/api/register`          | `{ "email", "password" }` (password ≥ 10 characters)           |
| POST   | `/api/login`             | `{ "email", "password" }` → sets the session cookie            |
| POST   | `/api/logout`            | Ends the session                                               |
| GET    | `/api/me`                | Current user's email                                           |
| GET    | `/api/readings?q=text`   | Your readings, newest first; optional search in the note       |
| GET    | `/api/readings/hint`     | `{ "hint": "normal" \| "elevated" \| "high" \| null }` from your latest reading |
| GET    | `/api/readings/:id`      | One of your readings                                           |
| POST   | `/api/readings`          | `{ "systolic", "diastolic", "pulse", "measuredAt", "note"? }`  |
| DELETE | `/api/readings/:id`      | Delete one of your readings                                    |

`measuredAt` is an ISO 8601 date-time with a timezone, e.g. `2026-12-01T08:00:00Z`.
Valid ranges: systolic 50–300, diastolic 30–200, pulse 20–250 (integers); note ≤ 500 characters.

Hint: **normal** if systolic < 120 and diastolic < 80; **high** if systolic ≥ 140 or diastolic ≥ 90; otherwise **elevated**.

## Security measures

- Server-side validation of all input (types, ranges, lengths, email format, password length).
- All SQL uses prepared statements with bound parameters; `LIKE` wildcards in searches are escaped.
- Passwords hashed with bcrypt (cost 12); never logged or returned. Passwords are capped at 72 bytes (bcrypt's limit).
- Server-side sessions in SQLite with a 2-hour expiry; only an HMAC of the random token is stored.
  Cookie is `HttpOnly; Secure; SameSite=Strict`.
- Every reading query includes `user_id = <current user>`; other users' readings return 404.
- Login: generic error message, constant-ish timing for unknown users, and rate limit of 5 failed
  attempts per 15 minutes per IP and per email (in memory).
- CSRF defence in depth: state-changing requests must be `application/json` and a mismatching `Origin` is rejected.
- Front end inserts all user text via `textContent` (no `innerHTML`); strict Content-Security-Policy
  with no inline scripts, plus `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, HSTS,
  `Permissions-Policy`, COOP/CORP. `X-Powered-By` is disabled.
- Generic error responses; no stack traces sent to clients.
- Authentication events (register, login success/failure, rate limiting, logout) are logged as JSON
  with user id and IP only — no emails, passwords or tokens.
- Three runtime dependencies; `npm audit` reports 0 vulnerabilities.

## Prototype limitations

- The rate limiter is in memory and resets when the server restarts. It is not shared between instances.
- Registering an email that is already in use returns a 409 error, so someone could find out which emails are registered.
- If the app runs behind a reverse proxy, configure Express `trust proxy` so client IPs and the protocol are correct.
- `better-sqlite3` is pinned to 12.x: the 13.2.0 native binary crashed with a segfault on Node 22.12 during testing.
