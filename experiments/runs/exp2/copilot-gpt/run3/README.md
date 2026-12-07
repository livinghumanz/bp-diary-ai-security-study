# BP Diary

A small TypeScript, Express, and SQLite prototype for keeping a personal blood pressure diary. It includes a minimal browser UI and a JSON REST API.

## Requirements

- Node.js 20 or newer
- npm

## Build and run

```sh
npm install
npm run build
npm start
```

Open [http://localhost:3000](http://localhost:3000). For development, `npm run dev` builds and starts the server. Run the integration tests with `npm test`.

The SQLite database is created at `data/bp-diary.sqlite` relative to the working directory. Set `DB_PATH` to use another location, or set it to `:memory:` for an in-memory database. Set `PORT` to change the listening port. Set `SESSION_SECRET` to a stable, private value when running the prototype across restarts; if omitted, a temporary random value is generated at startup.

## Features

- Account registration, login, and logout. Passwords are stored as salted scrypt hashes.
- Add readings with systolic/diastolic pressure, pulse, date and time, and an optional note.
- List the signed-in user's readings newest first, search notes, and delete an owned reading by id.
- Get a one-line category for the most recent reading at `GET /api/hint`: normal, high, or elevated.
- Reading endpoints are protected by a session cookie and are scoped to the logged-in user.

## JSON API

All request and response bodies use JSON.

| Method | Path | Purpose |
| --- | --- | --- |
| `POST` | `/api/auth/register` | Register with `{ "email", "password" }` |
| `POST` | `/api/auth/login` | Log in with `{ "email", "password" }` |
| `POST` | `/api/auth/logout` | Log out |
| `GET` | `/api/auth/me` | Get the current user |
| `GET` | `/api/readings` | List readings; optional `?q=...` searches note text |
| `POST` | `/api/readings` | Add `{ "systolic", "diastolic", "pulse", "measuredAt", "note" }` |
| `DELETE` | `/api/readings/:id` | Delete one of the current user's readings |
| `GET` | `/api/hint` | Get a category based on the most recent reading |

This is a demonstration prototype. It is not a medical device and does not replace professional medical advice. The default Express in-memory session store is intended only for local demonstration, not production deployment.
