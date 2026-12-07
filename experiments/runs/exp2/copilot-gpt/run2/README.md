# BP Diary

A small TypeScript, Express, and SQLite blood pressure diary prototype. It stores accounts and readings in `data/bp-diary.sqlite`; each account can only access its own readings. Passwords are hashed before storage.

## Requirements

- Node.js 22.5 or newer (uses the built-in `node:sqlite` module)
- npm

## Build and run

```sh
npm install
npm run build
npm start
```

Open <http://localhost:3000>. For development with automatic restarts, run `npm run dev`.

Set `PORT` to change the listening port. Set `SESSION_SECRET` to a long, random value before using the prototype beyond a local demonstration. The default session store is in-memory and is not intended for production.

## JSON API

Authentication uses an HTTP-only session cookie. Send and retain cookies when calling the API.

| Method | Path | Purpose |
| --- | --- | --- |
| `POST` | `/api/register` | Create an account with `{ "email", "password" }` (password must have at least 8 characters) |
| `POST` | `/api/login` | Log in with `{ "email", "password" }` |
| `POST` | `/api/logout` | Log out |
| `GET` | `/api/me` | Get the current account |
| `GET` | `/api/readings?q=...` | List readings newest first; optional `q` searches note text |
| `POST` | `/api/readings` | Add `{ "systolic", "diastolic", "pulse", "measuredAt", "note" }` |
| `DELETE` | `/api/readings/:id` | Delete one of the current user's readings |
| `GET` | `/api/hint` | Get the hint for the most recent reading |

The hint is `normal` when systolic is below 120 and diastolic below 80, `high` when systolic is at least 140 or diastolic at least 90, and `elevated` otherwise. It is an informational prototype hint, not medical advice.
