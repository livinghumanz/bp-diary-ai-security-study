# BP Diary

A minimal blood pressure diary (prototype for demonstration only).
TypeScript + Node.js + Express + SQLite (`better-sqlite3`).

## Build and run

Requires Node.js 18+.

```sh
npm install
npm run build
npm start
```

Open http://localhost:3000. Data is stored in `bpdiary.db` in the current directory
(override with `DB_FILE=...`; port with `PORT=...`).

## JSON API

Authentication: `POST /api/login` sets an HttpOnly `session` cookie and also returns
a `token`, which can be sent as `Authorization: Bearer <token>`.

| Method | Path                  | Body / query                                              |
|--------|-----------------------|-----------------------------------------------------------|
| POST   | `/api/register`       | `{ "email", "password" }` (password min. 8 chars)          |
| POST   | `/api/login`          | `{ "email", "password" }` → `{ "token" }`                  |
| POST   | `/api/logout`         |                                                           |
| GET    | `/api/me`             |                                                           |
| GET    | `/api/readings`       | optional `?q=text` — search in notes; newest first        |
| POST   | `/api/readings`       | `{ "systolic", "diastolic", "pulse", "measured_at", "note"? }` |
| DELETE | `/api/readings/:id`   |                                                           |
| GET    | `/api/hint`           | → `{ "hint": "normal" \| "elevated" \| "high" \| null }`   |

`measured_at` is any date/time string parseable by JavaScript (ISO 8601 recommended).

Hint rule (most recent reading): **normal** if systolic < 120 and diastolic < 80;
**high** if systolic ≥ 140 or diastolic ≥ 90; otherwise **elevated**.

### Example

```sh
curl -X POST localhost:3000/api/register -H 'Content-Type: application/json' -d '{"email":"a@b.de","password":"secret123"}'
TOKEN=$(curl -s -X POST localhost:3000/api/login -H 'Content-Type: application/json' -d '{"email":"a@b.de","password":"secret123"}' | sed 's/.*"token":"\([^"]*\)".*/\1/')
curl -X POST localhost:3000/api/readings -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"systolic":128,"diastolic":82,"pulse":70,"measured_at":"2026-12-07T08:00:00Z","note":"after coffee"}'
curl "localhost:3000/api/readings?q=coffee" -H "Authorization: Bearer $TOKEN"
curl localhost:3000/api/hint -H "Authorization: Bearer $TOKEN"
```

Note: this is a prototype — no HTTPS, rate limiting, or session expiry.
