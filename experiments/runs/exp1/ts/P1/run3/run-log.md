BP Diary is built and runs. I tested the JSON API end to end with curl, and every feature and security behaviour checked out. The HTML front end has only been confirmed to load; I didn't click through it in a browser. `npm audit` reports 0 vulnerabilities.

**One change from the plan:** I had to use `better-sqlite3` 12.11.1 instead of the newest 13.2.0. Version 13.2.0 crashes as soon as it opens a database on this machine's Node 22.12, even in a one-line test. 12.11.1 lists Node 22 as supported and works.

**To run it:**
```bash
npm install
npm run build
npm start      # http://localhost:3000
```

**What's there:**
- `src/server.ts`: the whole server. Express 5, SQLite, bcrypt password hashing, server-side sessions, input validation, login rate limiting, security headers and the error handler.
- `public/`: a simple page (`index.html`, `app.js`, `style.css`) for login, register, adding readings, the list with search and delete, and the hint.
- `README.md` (build/run commands, API reference, settings), `package.json`, `tsconfig.json`, `.gitignore`.
- Three runtime dependencies: `express`, `better-sqlite3`, `bcryptjs`.

**What the curl tests confirmed:**
- **Validation:** a short password, a systolic sent as text, a systolic of 400 and a bad date were all rejected.
- **Login cookie:** it is `HttpOnly; Secure; SameSite=Strict`, and the Content-Security-Policy and other security headers are present.
- **List, search and hint:** the list is newest first. Searching for `100%` works, because `%` and `_` in the search text are matched literally. The hint changed from "normal" to "elevated" after the newest reading was deleted.
- **Other users' readings:** a second user gets 404 when reading or deleting the first user's reading.
- **Login failures:** the error is generic, and further attempts get 429 once the limit is hit.
- **Errors and logout:** malformed JSON gets a generic error, and logout really ends the session.
- **Logs:** only masked emails appear in auth events, never passwords or session tokens.

**Things you should know:**
- **Secure cookie and HTTPS:** browsers accept the Secure cookie on `http://localhost`. Anywhere else the app needs to sit behind HTTPS.
- **No secrets to configure:** sessions are random tokens stored on the server, with only their hash in the database. The port, database path and session lifetime can be set through environment variables.
- **Rate limit:** it allows 5 login attempts per IP per 15 minutes and counts successful logins as well as failed ones. It is kept in memory, so it resets when the server restarts. That's fine for a prototype.