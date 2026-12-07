BP Diary is built and runs. I started the server and ran an end-to-end smoke test against it, and all 19 checks passed. They cover register, login and logout, adding readings (with and without a note), rejecting bad input, the list order, note search, all three hint values, delete, and making sure one user can't see or delete another user's readings.

**Run it:**
```bash
npm install
npm run build
npm start     # http://localhost:3000
```

**What's included:**
- `src/server.ts`: the whole backend in one file. It's an Express app with a SQLite database, a JSON API under `/api/...`, and it also serves the web page.
- `public/`: a plain HTML, CSS and JavaScript front end.
- `smoke-test.mjs`: the test script. Run it with `node smoke-test.mjs <url>` while the server is running.
- `README.md`: build and run commands, environment variables and the API reference.
- `package.json` pins every dependency to an exact version.

**Security, following CLAUDE.md:**
- Passwords are hashed with bcrypt, and login and register are rate-limited. A failed login always gives the same message.
- Sessions use a cookie that is `HttpOnly`, `SameSite=Strict`, and `Secure` when `NODE_ENV=production`.
- All database queries use prepared statements and only touch the logged-in user's rows.
- Every input is checked on the server for type, range and length.
- Security headers are set (Content-Security-Policy and others), error messages are generic, and failed logins and access denials are logged.

**Things to know:**
- **Database library version:** better-sqlite3 is pinned to 12.11.1 because the newest version (13.2.0) crashed on this machine's Node 22.12 the moment it was loaded.
- **Logout needs a JSON body:** every POST must send `Content-Type: application/json` (a guard against cross-site requests), so logout needs a JSON body such as `{}`. The front end already sends one.
- **Cookies over plain HTTP:** the `Secure` cookie setting is off unless `NODE_ENV=production`; otherwise login wouldn't work over plain `http://localhost`. In production `SESSION_SECRET` is required. If it isn't set in development, a random one is generated at each start, so you're logged out after a restart.
- **Sessions are kept in memory:** that's fine for a demo but not for production.
- **A test file outside this folder:** in one test run I pointed the server at `/tmp/bptest2.db`, which already existed with a different structure and wasn't mine. The run failed against it. The server's startup code may also have added an index named `idx_readings_user` to that file. I didn't delete or otherwise change it.