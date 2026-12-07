# BP Diary

A small blood pressure diary (prototype). TypeScript + Node.js + Express, SQLite storage,
JSON REST API and a minimal HTML front end served by the same app.

## Requirements

- Node.js 22 or newer

## Build and run

```bash
npm install
npm run build
npm start
```

Then open http://localhost:3000.

### Configuration (environment variables)

| Variable         | Default            | Purpose                                                        |
|------------------|--------------------|----------------------------------------------------------------|
| `PORT`           | `3000`             | HTTP port                                                      |
| `DB_FILE`        | `./bpdiary.db`     | SQLite database file (created automatically)                   |
| `SESSION_SECRET` | random per process | Session signing secret. **Required** when `NODE_ENV=production` |
| `NODE_ENV`       | –                  | `production` turns on `Secure` cookies (HTTPS required) and trusts one proxy hop |

If `SESSION_SECRET` is not set outside production, a random secret is generated at startup,
so sessions do not survive a restart.

## Smoke test

With the server running:

```bash
node smoke-test.mjs http://localhost:3000
```

## REST API

All bodies are JSON. Send `Content-Type: application/json` on every POST (including logout).
Authentication uses a session cookie (`HttpOnly`, `SameSite=Strict`).

| Method | Path                     | Description                                                      |
|--------|--------------------------|------------------------------------------------------------------|
| POST   | `/api/register`          | `{email, password}` (password 8–72 chars). Logs the user in.     |
| POST   | `/api/login`             | `{email, password}`                                              |
| POST   | `/api/logout`            | Ends the session                                                 |
| GET    | `/api/me`                | 200 if logged in, 401 otherwise                                  |
| GET    | `/api/readings[?q=text]` | Your readings, newest first; `q` searches the note text          |
| POST   | `/api/readings`          | `{systolic, diastolic, pulse, measured_at: "YYYY-MM-DDTHH:MM", note?}` |
| DELETE | `/api/readings/:id`      | Deletes one of your readings (404 if it is missing or not yours) |
| GET    | `/api/hint`              | `{hint: "normal" \| "elevated" \| "high" \| null}` from the most recent reading |

Hint rules: **normal** if systolic < 120 and diastolic < 80; **high** if systolic ≥ 140 or
diastolic ≥ 90; otherwise **elevated**.

## Security notes

- Passwords are hashed with bcrypt (cost 12). Login and register are rate-limited (20 per 15 minutes per IP).
- All SQL uses prepared statements. Each query is scoped to the logged-in user.
- Security headers are set with helmet (CSP, frame-ancestors none, nosniff, no-referrer, HSTS).
- The front end renders user data with `textContent` only.
- Sessions are kept in memory (express-session MemoryStore). That is fine for this demo but not for production.
