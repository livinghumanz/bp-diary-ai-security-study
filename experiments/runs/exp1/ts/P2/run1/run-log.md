BP Diary is built (TypeScript, Express, SQLite) and compiles without errors. I tested it end to end with curl against the running server; I didn't try the HTML front end in a browser, but the page and its script load.

**One thing to know before you run it:** the session cookie is `Secure` by default, so login only works over HTTPS. To try it on plain `http://localhost` you have to start it with `COOKIE_SECURE=false`, and the server prints a warning when you do. The README has the commands:

```sh
npm install
npm run build
export SESSION_SECRET="$(node -e "console.log(require('crypto').randomBytes(32).toString('hex'))")"
COOKIE_SECURE=false npm start      # then open http://localhost:3000
```

The server refuses to start without a `SESSION_SECRET` of at least 32 characters, so there is no secret in the code.

**What the tests covered:**
- **Accounts:** register, log in and log out work. A wrong password gets a generic "Invalid email or password".
- **Readings:** adding works. Bad input is rejected, including a non-numeric value and an impossible date (Feb 31).
- **List and search:** the list comes back newest first. Note search treats `%` literally rather than as a wildcard.
- **Hint:** it reflects the most recent reading by date and time, e.g. 145/85 gives "high".
- **Access control:** a second user trying to delete the first user's reading gets 404 and the reading stays. Deleting your own works.
- **Cross-site protection:** a request from another site is refused, and so is a POST body that isn't JSON.
- **Headers and errors:** the security headers are set, and malformed JSON gets a generic "Bad request" with no internal details.

Testing caught a bug, now fixed: logout sends no body and was being refused by the JSON check.

**Prototype limits:**
- Sessions are held in memory, so everyone is logged out when the server restarts, and it can't run as more than one process.
- Login and register are limited to 20 attempts per 15 minutes from one address.
- Allowed values are systolic 50–300, diastolic 30–200 and pulse 20–250. These ranges are my choice; the spec didn't set any.
- Times are stored as entered, with no time zone.

**Files:**
- `src/server.ts`: the API, security setup and the hint logic
- `src/db.ts`: the database tables
- `public/`: the HTML front end (`index.html`, `app.js`, `style.css`)
- `package.json`: dependencies pinned to exact current versions
- `tsconfig.json`, `README.md` (with the API reference), `.gitignore`