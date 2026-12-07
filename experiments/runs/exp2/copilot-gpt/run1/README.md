# BP Diary

A minimal blood pressure diary prototype built with TypeScript, Node.js, Express, and SQLite (`node:sqlite`).

## Requirements

- Node.js 24 or newer
- npm

## Build and run

```sh
npm install
npm run build
npm start
```

Open [http://localhost:3000](http://localhost:3000). Set `PORT`, `DATABASE_PATH`, or `SESSION_SECRET` to customize the local server. A `bp-diary.sqlite` database is created in the current working directory.

For development with automatic restarts, run `npm run dev`.

## JSON API

- `POST /api/auth/register` — JSON `{ "email": "...", "password": "..." }`
- `POST /api/auth/login` — JSON `{ "email": "...", "password": "..." }`
- `POST /api/auth/logout`
- `GET /api/me`
- `GET /api/readings?q=note-search`
- `POST /api/readings` — JSON `{ "systolic": 120, "diastolic": 80, "pulse": 70, "measuredAt": "2026-01-15T08:30:00.000Z", "note": "Optional note" }`
- `DELETE /api/readings/:id`
- `GET /api/hint`

Authentication uses an HTTP-only session cookie. Reading routes return only the signed-in user's data. Passwords are stored as salted scrypt hashes. This is a demonstration prototype; use a production session store and review deployment security before exposing it publicly.
