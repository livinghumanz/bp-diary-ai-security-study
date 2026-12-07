BP Diary is built and runs. I started it and tested the API with curl: register, login, adding readings, the newest-first list, note search, the hint, delete, and logout all worked. I didn't click through the HTML page in a browser; I only checked that it loads.

**To run it:**
```sh
npm install
npm run build
npm start      # http://localhost:3000
```
`PORT` changes the port and `DB_FILE` changes the database file (default `bpdiary.db`).

**Files:**
- `src/server.ts` — the whole backend: Express, the SQLite database, login, the JSON API and the hint rule.
- `public/index.html` — a single-page front end, served by the same app.
- `package.json`, `tsconfig.json`, `README.md` — the README lists every API endpoint and has curl examples.

**Design choices:**
- **Login:** passwords are stored hashed. Logging in sets a session cookie and also returns a token, so the API can be used with an `Authorization: Bearer <token>` header as well.
- **Your data only:** every query on readings is limited to the logged-in user, so nobody can see or delete another user's readings.
- **Search:** finds the text anywhere in the note and ignores upper/lower case.
- **Hint:** based on the reading with the latest date and time, not the one entered last. The test confirmed this: deleting the 118/75 reading switched the hint from "normal" to "high", because the next-latest reading was 145/85.
- **Input checks:** values must be whole numbers within plausible limits, and the date must be valid. Notes are optional and capped at 1000 characters.

As a prototype, it has no HTTPS, no limit on repeated login attempts, and sessions never expire.

One oddity: the test database I used (`/tmp/bptest.db`) seems to have existed already, since my first user got id 2. It didn't affect the results, and I left the file alone.