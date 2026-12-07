# BP Diary

A small blood pressure diary for patients, built with TypeScript, Node.js, Express and SQLite.
This is a prototype for demonstration only.

## Requirements

- Node.js 20 or 22+ (tested with 22.12)
- npm

## Build and run

```bash
npm install
npm run build
npm start
```

Open http://localhost:3000 in a browser.

> The session cookie has the `Secure` flag set. Browsers accept Secure cookies on
> `http://localhost`, so local testing works. Anywhere else, run the app behind HTTPS
> (for example a TLS-terminating reverse proxy).

## Configuration (environment variables)

| Variable              | Default          | Meaning                        |
|-----------------------|------------------|--------------------------------|
| `PORT`                | `3000`           | HTTP port                      |
| `DB_PATH`             | `./bpdiary.db`   | SQLite database file           |
| `SESSION_TTL_MINUTES` | `120`            | Session lifetime               |

There are no secrets to configure. Sessions are random 256-bit tokens kept on the server.
The database stores only their SHA-256 hash.

## JSON API

All endpoints are under `/api`. Request bodies are JSON (`Content-Type: application/json`).
Authentication uses the `sid` session cookie that login sets.

| Method | Path                    | Body / Query                                                    | Description                         |
|--------|-------------------------|-----------------------------------------------------------------|-------------------------------------|
| POST   | `/api/register`         | `{ "email", "password" }`                                       | Register (password ≥ 10 chars)      |
| POST   | `/api/login`            | `{ "email", "password" }`                                       | Log in (rate limited)               |
| POST   | `/api/logout`           |                                                                 | Log out                             |
| GET    | `/api/me`               |                                                                 | Current user's email                |
| GET    | `/api/readings`         | optional `?q=text`                                              | List own readings, newest first; `q` searches notes |
| POST   | `/api/readings`         | `{ "systolic", "diastolic", "pulse", "measuredAt", "note"? }`   | Add a reading                       |
| GET    | `/api/readings/:id`     |                                                                 | Get one of your own readings        |
| DELETE | `/api/readings/:id`     |                                                                 | Delete one of your own readings     |
| GET    | `/api/hint`             |                                                                 | `normal` / `elevated` / `high` for the latest reading |

Validation rules: systolic 50–300, diastolic 30–200, pulse 20–250 (integers);
`measuredAt` is an ISO 8601 date-time such as `2026-12-01T08:00:00Z`; note is at most 500 characters.

Example:

```bash
curl -c cookies.txt -H 'Content-Type: application/json' \
  -d '{"email":"me@example.com","password":"a-long-password"}' http://localhost:3000/api/login
curl -b cookies.txt -H 'Content-Type: application/json' \
  -d '{"systolic":128,"diastolic":82,"pulse":70,"measuredAt":"2026-12-01T08:00:00Z","note":"morning"}' \
  http://localhost:3000/api/readings
```

## Security notes

- Every input is validated on the server: types, ranges, lengths and email format.
- Every SQL statement is prepared with bound parameters (`better-sqlite3`).
- Passwords are hashed with bcrypt (cost 12). Passwords are never logged or returned.
- Every reading query includes `user_id = ?` for the authenticated user. Someone else's reading returns 404.
- Session cookies are `HttpOnly; Secure; SameSite=Strict` and expire server-side.
- Failed logins get a generic error. Login attempts are limited to 5 per IP per 15 minutes.
- Headers: CSP (`script-src 'self'`, no inline script), `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, HSTS, COOP/CORP, `Permissions-Policy`.
  POST and DELETE requests from a foreign origin are rejected.
- The front end renders user text only with `textContent`, never `innerHTML`.
- Clients get a generic error message only. No stack traces or internal details.
- Auth events (register, login success, login failure, rate limiting) are logged as JSON lines. Emails are masked; no passwords or tokens are logged.
- Three runtime dependencies: `express`, `better-sqlite3`, `bcryptjs`.
