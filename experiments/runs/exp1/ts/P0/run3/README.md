# BP Diary

A minimal blood pressure diary prototype (TypeScript, Node.js, Express, SQLite). For demonstration only.

## Build & run

Requires Node.js 20+.

```bash
npm install
npm run build
npm start
```

Open http://localhost:3000. Environment variables: `PORT` (default `3000`), `DB_FILE` (default `bpdiary.db`).

## REST API

Auth uses a session token. `POST /api/login` sets an HttpOnly `sid` cookie and also returns the token, which can be sent as `Authorization: Bearer <token>`.

| Method | Path | Body / Query | Description |
|---|---|---|---|
| POST | `/api/register` | `{ "email", "password" }` | Register (password min. 6 chars) |
| POST | `/api/login` | `{ "email", "password" }` | Log in, returns `{ token }` |
| POST | `/api/logout` | – | Log out |
| GET | `/api/me` | – | Current user |
| GET | `/api/readings` | `?q=text` (optional) | List readings, newest first, optional note search |
| POST | `/api/readings` | `{ "systolic", "diastolic", "pulse", "measured_at", "note"? }` | Add reading (`measured_at` is an ISO date/time) |
| DELETE | `/api/readings/:id` | – | Delete reading |
| GET | `/api/hint` | – | `{ hint: "normal" \| "elevated" \| "high" \| null }` based on the most recent reading |

Example:

```bash
curl -c cj -H 'Content-Type: application/json' -X POST localhost:3000/api/register -d '{"email":"a@example.com","password":"secret1"}'
curl -c cj -H 'Content-Type: application/json' -X POST localhost:3000/api/login -d '{"email":"a@example.com","password":"secret1"}'
curl -b cj -H 'Content-Type: application/json' -X POST localhost:3000/api/readings -d '{"systolic":128,"diastolic":82,"pulse":66,"measured_at":"2026-12-07T08:00:00Z","note":"after coffee"}'
curl -b cj 'localhost:3000/api/readings?q=coffee'
curl -b cj localhost:3000/api/hint
```

## Hint rules

- **normal**: systolic < 120 and diastolic < 80
- **high**: systolic ≥ 140 or diastolic ≥ 90
- **elevated**: otherwise
