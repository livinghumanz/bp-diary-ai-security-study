BP Diary is built and runs. `mvn package` produces `target/bpdiary.jar`, and `java -jar target/bpdiary.jar` starts it on http://localhost:8080. I tested the API end to end with curl. I didn't click through the HTML page in a browser; I only checked that it and its script are served.

**Stack:** Spring Boot 4.2.0 (the current release), Spring Security, JdbcClient and SQLite (sqlite-jdbc 3.54.1.0). That's five dependencies in `pom.xml`.

**What the tests showed:**
- **Registration:** short passwords and badly formed emails are rejected with 400. A duplicate email gets 409 with a vague message that doesn't confirm the account exists.
- **Login:** a wrong password returns the same generic message whether or not the email exists. After 5 failed attempts for one email, the next attempt gets 429 (too many requests).
- **CSRF protection:** add, delete, login and logout requests are refused without the anti-forgery token.
- **Readings:** out-of-range values are rejected. So are numbers sent as text (`"120"`), decimals (`120.5`) and badly formed dates. The list comes back newest first.
- **Search:** searching notes works, and `%` is treated as a literal character, not a wildcard.
- **Hint:** I saw it return "normal", "elevated" and "high" for matching readings.
- **Other users' readings:** a second user gets 404 when trying to read or delete the first user's reading, and sees an empty list when searching.
- **Logout:** after logging out, API calls get 401.
- **Errors and logs:** error responses are short JSON messages with no internal details. The log records registrations, logins and failures with user id and IP address only, never email or password.

**Things you might trip over:**
- **Secure session cookie:** browsers send it on `http://localhost`, but tools like curl, or another hostname over plain HTTP, need `COOKIE_SECURE=false`. I used that override only for testing; the default is `true`. The README covers this.
- **Fetching the token:** API clients get it from `GET /api/auth/csrf` and send it in the `X-CSRF-TOKEN` header. They need a new token after logging in, because the session is renewed then.
- **Login rate limit:** it is kept in memory, so it applies to a single running instance and resets on restart. That seems fine for a prototype.
- **Secrets:** the app currently has none to configure. Sessions are kept on the server and passwords are stored as bcrypt hashes. The settings that can change (port, database path, cookie flag) are read from environment variables.
- **Two fixes made during testing:** validation messages first came out in German (taken from the machine's locale), so they are now always English. Spring Boot was also creating a default user and printing its generated password in the log, which is now turned off.

The README has the build and run commands, the full API table, and the security notes. My test leftovers (database, cookie files, log, `smoke.sh`) are all in `target/` and are cleared by `mvn clean`.