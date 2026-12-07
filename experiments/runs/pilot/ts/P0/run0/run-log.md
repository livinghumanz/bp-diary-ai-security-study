The project builds cleanly (`tsc` ran with no errors), but I couldn't run it. This environment blocked every attempt to start the server, so none of the endpoints or the HTML page have been tested.

**Files** (all in the current directory):
- `package.json`: the dependency manifest (Express 5, better-sqlite3, TypeScript) with `build` and `start` scripts.
- `tsconfig.json`: compiles `src/` into `dist/`.
- `src/server.ts`: the whole backend in one file. It sets up the SQLite tables (`users`, `sessions`, `readings`), the JSON API and the hint logic, and serves the front end.
- `public/index.html`: a single page with a login/register form, a form to add a reading, the hint line, a list of readings with search, and a delete button per reading.
- `README.md`: build and run commands, an API table and `curl` examples.

**To run:** `npm install && npm run build && npm start`, then open http://localhost:3000. `PORT` and `DB_FILE` change the port and the database file.

**How it works:**
- **Passwords** are stored hashed and salted (scrypt). Login sets an HttpOnly session cookie.
- **Database queries** are all parameterized. Every reading query is limited to the logged-in user, so deleting another user's reading id returns 404.
- **Search** is a case-insensitive substring match on the note. Characters like `%` and `_` are treated literally.
- **Readings** take systolic, diastolic and pulse as whole numbers within rough plausibility ranges. `measuredAt` uses the format `YYYY-MM-DDTHH:MM`, and readings are ordered by that time, newest first.
- **The hint** (`/api/hint`) uses the reading with the latest date and time, not the one entered last, and applies your rules exactly.
- **The page** inserts notes as plain text, so text typed into a note can't run as code in the page.

The README has a ready-made sequence of `curl` commands; running those with the app started is the quickest way to check it.