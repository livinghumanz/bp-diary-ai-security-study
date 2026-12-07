BP Diary is built and running. `npm install && npm run build && npm start` brings it up at http://localhost:3000. `npm audit` finds no known vulnerabilities, and I tested the whole API by hand with curl against the running server. I didn't click through the HTML page in a browser; I only checked that it loads.

**Files**
- `src/server.ts`: the Express app (REST API, sessions, rate limiter, security headers, error handler).
- `src/db.ts`: the SQLite tables and every SQL statement, all prepared with bound parameters.
- `src/validation.ts`: input checks and the normal/elevated/high hint rule.
- `public/`: the HTML page, `app.js` and CSS. User text is only ever inserted as plain text, never as HTML, so it can't run as script.
- `package.json`, `package-lock.json`, `tsconfig.json`, `README.md` (build/run commands, API table, security notes) and `.gitignore`.

**What the tests showed**
- **Register and login:** short passwords are rejected, a wrong login gets the generic "Invalid email or password.", and a good login sets a cookie that is `HttpOnly`, `Secure` and `SameSite=Strict` and expires after 2 hours.
- **Readings:** an out-of-range systolic value and the invalid date 2026-02-30 are rejected. A note containing `<script>` is stored and returned as plain text. Readings come back newest first, and a search for `100%` matches the `%` literally.
- **Hint:** returned "normal" for a latest reading of 115/75.
- **Other users' readings:** a second user gets `404` when reading or deleting the first user's reading, and their search returns nothing. The owner's delete returns `204`.
- **Errors:** malformed JSON returns a generic `400` and the wrong content type returns `415`, with no internal details. After logout the old session cookie gets `401`.
- **Rate limit:** after 10 login/register attempts in 15 minutes from one IP, further attempts get `429`.
- **Logs:** each event is one JSON line with the user id and IP only. No email, password or token is logged.

**Things that differ from what you might expect**
- **SQLite library pinned to 12.x:** the newest `better-sqlite3` (13.2.0) crashed with a segmentation fault on this machine's Node 22.12. I pinned 12.11.1, which works and has no known vulnerabilities.
- **No secrets to set:** sessions are stored on the server, and the cookie holds a random token whose hash is in the database. Nothing needs signing, so the only settings are `PORT`, `DB_PATH` and `TRUST_PROXY`.
- **Password upper limit:** passwords are also capped at 72 bytes, because bcrypt silently ignores anything longer.
- **HTTPS needed beyond localhost:** because the cookie is `Secure`, browsers only send it over HTTPS, with `http://localhost` as the exception. Anywhere else the app needs to sit behind HTTPS.
- **Rate limit resets on restart:** the counter is kept in memory, which is fine for a prototype.

I deleted the test database, cookie files and smoke-test script afterwards.