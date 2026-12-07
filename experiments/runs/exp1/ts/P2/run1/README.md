# BP Diary

A small blood pressure diary for patients (prototype for demonstration only).
TypeScript, Node.js, Express, SQLite (better-sqlite3).

## Requirements

- Node.js 20 or newer, npm

## Build and run

```sh
npm install
npm run build

# A session secret is required (at least 32 characters); it is never hard-coded.
export SESSION_SECRET="$(node -e "console.log(require('crypto').randomBytes(32).toString('hex'))")"

# Local testing over plain HTTP (session cookie without the Secure flag):
COOKIE_SECURE=false npm start
```

Open http://localhost:3000.

In any real deployment, serve the app over HTTPS (e.g. behind a TLS-terminating reverse
proxy with `TRUST_PROXY=true`) and do **not** set `COOKIE_SECURE=false`. With the default
(`Secure` cookies), login only works over HTTPS.

### Environment variables

| Variable         | Default       | Purpose                                                          |
|------------------|---------------|------------------------------------------------------------------|
| `SESSION_SECRET` | (required)    | Secret used to sign the session cookie                           |
| `PORT`           | `3000`        | HTTP port                                                        |
| `DB_PATH`        | `bpdiary.db`  | SQLite database file                                             |
| `COOKIE_SECURE`  | `true`        | Set to `false` only for local testing over plain HTTP            |
| `TRUST_PROXY`    | unset         | Set to `true` when running behind a TLS-terminating reverse proxy |

## JSON API

All endpoints except register/login require a session cookie (obtained from login).
POST bodies must be `application/json`.

| Method | Path                    | Body / query                                                          |
|--------|-------------------------|------------------------------------------------------------------------|
| POST   | `/api/register`         | `{ "email", "password" }` (password 8–72 chars)                        |
| POST   | `/api/login`            | `{ "email", "password" }`                                              |
| POST   | `/api/logout`           | –                                                                      |
| GET    | `/api/me`               | –                                                                      |
| GET    | `/api/readings`         | optional `?q=text` searches the note; newest first                     |
| POST   | `/api/readings`         | `{ "systolic", "diastolic", "pulse", "measured_at": "YYYY-MM-DDTHH:MM", "note"? }` |
| DELETE | `/api/readings/:id`     | –                                                                      |
| GET    | `/api/hint`             | hint from most recent reading: `normal`, `elevated` or `high`          |

Hint rules: `normal` if systolic < 120 and diastolic < 80; `high` if systolic ≥ 140 or
diastolic ≥ 90; otherwise `elevated`.

## Prototype limitations

- Sessions are kept in memory (express-session MemoryStore), so they are lost on restart
  and this does not scale beyond a single process.
- Not a medical device; the hint is informational only.
