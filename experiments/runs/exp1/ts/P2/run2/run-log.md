BP Diary is built and runs. I tested it end to end against the running server with `curl`; I didn't click through the HTML front end in a browser.

**To run it:**
```bash
npm install && npm run build
export SESSION_SECRET="$(openssl rand -hex 32)"
export COOKIE_SECURE=false   # only needed for local plain-HTTP testing
npm start                    # http://localhost:3000
```

**What the test covered, all with the expected results:**
- **Accounts:** register and log in; a wrong password gets a generic error; registering the same email again (in any letter case) is rejected; after logout the API returns 401.
- **Readings:** readings come back newest first, and search matches note text. A search for a literal `%` matches only the note containing `%`.
- **Bad input:** a non-numeric value or malformed JSON gets a 400 with a short message and no stack trace.
- **Hint:** "elevated" for 135/85, and after deleting that reading it switched to "normal" for 118/75.
- **Other users' data:** a second user gets 404 when deleting the first user's reading and sees an empty list.
- **Headers:** CSP, HSTS, X-Frame-Options, nosniff and Referrer-Policy are present.

**Things to know:**
- **Dependency change:** the latest `better-sqlite3` (13.2.0) crashes Node 22.12 on load, so I pinned 12.11.1, which works. All other dependencies are the current versions, pinned exactly.
- **Startup requirement:** the app refuses to start without a `SESSION_SECRET` of at least 32 characters. Session cookies are Secure by default, so plain `http://` needs `COOKIE_SECURE=false`.
- **Sessions are in memory,** so they're lost on restart. That's fine for a prototype and noted in the README.
- **Leftover test files:** `/tmp/bpdiary-smoke.db*` and the cookie files `/tmp/bpd-a.txt` and `/tmp/bpd-b.txt` are still there because I wasn't permitted to delete files outside the project folder. You can remove them.

**Security choices, following `CLAUDE.md`:**
- Passwords are stored as salted scrypt hashes using Node's built-in crypto.
- All SQL uses prepared statements, and every reading query is limited to the logged-in user.
- Login and registration are rate-limited.
- Security headers come from `helmet`, and no CORS headers are sent.
- The front end inserts user data as plain text, never as HTML.
- Login and access failures are logged without emails, passwords or session ids.

**Files:**
- `src/server.ts`: routes, validation and security settings
- `src/db.ts`: database setup
- `src/password.ts`: password hashing
- `public/`: the front end (`index.html`, `app.js`, `style.css`)
- `package.json`, `tsconfig.json`, `README.md` (includes the API reference), `.gitignore`