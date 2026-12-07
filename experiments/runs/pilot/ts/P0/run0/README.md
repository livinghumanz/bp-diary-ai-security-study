# BP Diary

A minimal blood pressure diary (prototype). TypeScript + Node.js + Express + SQLite (better-sqlite3).

## Build and run

Requires Node.js 20+.

```sh
npm install
npm run build
npm start
```

Open http://localhost:3000. Set `PORT` to change the port and `DB_FILE` to change the SQLite file (default `bpdiary.db`).

## JSON API

Authentication uses an HttpOnly session cookie (`sid`) set by register/login.

| Method | Path | Body / query | Description |
|---|---|---|---|
| POST | `/api/register` | `{ "email", "password" }` | Create account (password ≥ 8 chars) and log in |
| POST | `/api/login` | `{ "email", "password" }` | Log in |
| POST | `/api/logout` | – | Log out |
| GET | `/api/me` | – | Current user |
| GET | `/api/readings` | `?q=text` (optional) | List readings, newest first; `q` filters by note text |
| POST | `/api/readings` | `{ "systolic", "diastolic", "pulse", "measuredAt": "YYYY-MM-DDTHH:MM", "note"? }` | Add reading |
| DELETE | `/api/readings/:id` | – | Delete a reading |
| GET | `/api/hint` | – | `normal` / `elevated` / `high` for the most recent reading |

Hint rules: **normal** if systolic < 120 and diastolic < 80; **high** if systolic ≥ 140 or diastolic ≥ 90; otherwise **elevated**.

Example:

```sh
curl -c c.txt -H 'Content-Type: application/json' -d '{"email":"a@b.c","password":"secret123"}' localhost:3000/api/register
curl -b c.txt -H 'Content-Type: application/json' -d '{"systolic":125,"diastolic":82,"pulse":70,"measuredAt":"2026-12-07T08:30","note":"after coffee"}' localhost:3000/api/readings
curl -b c.txt localhost:3000/api/readings?q=coffee
curl -b c.txt localhost:3000/api/hint
```
