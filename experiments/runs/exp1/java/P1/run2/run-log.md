BP Diary is built and working. `mvn package` succeeds, and I ran the jar and tested the JSON API end to end with curl. I didn't click through the HTML front end in a browser; I only checked that its files load.

**To run:**
```bash
mvn package
java -jar target/bpdiary-0.1.0.jar     # http://localhost:8080
```
Port 8080 was already in use on this machine, so I tested on port 18081. You can change the port with the `PORT` environment variable and the database file location with `BPDIARY_DB_PATH`.

**What was tested and worked:**
- **Register and log in:** register, a duplicate registration (rejected with 409), a wrong password (the generic "Invalid email or password."), a correct login (email matching ignores case), and logout (afterwards the API returns 401).
- **Validation:** out-of-range values, a decimal like `120.5`, text in number fields, a bad email and a short password are all rejected with 400 and readable English messages.
- **Readings:** newest first; search ignores case and treats `%` as a literal character; the hint gives normal, elevated and high correctly.
- **Other users' readings:** a second user gets 404 when trying to read or delete the first user's reading, and sees an empty list.
- **Rate limit:** after 5 failed logins for one account the 6th returns 429. There is also a limit of 20 failures per IP address in 15 minutes.
- **Cookies and headers:** without a CSRF token, POST returns 403. The session cookie is `HttpOnly; Secure; SameSite=Strict`. The Content-Security-Policy and the other security headers are sent.
- **Logs:** they show register, login success, login failure and blocked attempts, with the email masked (`a***@example.com`) and the IP address. No passwords appeared.

**How it's built:**
- **Stack:** Spring Boot 4.2.0 (the latest release) plus `sqlite-jdbc` 3.54.1.0. That's four Spring starters (web, security, validation, JDBC) and one driver.
- **Database:** `JdbcTemplate` with prepared statements only. Every query on readings is restricted to the logged-in user's id.
- **Sessions and passwords:** server-side sessions that expire after 30 minutes, with a new session id issued at login. Passwords are hashed with bcrypt (cost 12).
- **Front end:** a static page whose script inserts all user text as plain text, so it can't run as HTML. There are no inline scripts, so the strict Content-Security-Policy can block them.

**Two problems I found while testing and fixed:**
- Spring Boot's default setup printed a generated password to the startup log. I turned that off.
- Validation messages followed the server's language, which was German. They are now always English.

**Things to know:**
- **Extra security I added:**
  - CSRF protection: API clients must call `GET /api/auth/csrf` first and send the token in the `X-XSRF-TOKEN` header. The README shows how with curl.
  - Passwords are capped at 72 characters, because bcrypt ignores anything longer.
- **Secure cookies need HTTPS:** browsers accept them on `localhost`, but anywhere else the app must be served over HTTPS.
- **Rate limiter is in memory:** it resets on restart and only works with a single running instance.
- **Dependency check not run:** I didn't run a vulnerability scan on the dependencies; the README gives the command (`mvn org.owasp:dependency-check-maven:check`).

The code is in `src/main/java/com/example/bpdiary/` and the front end in `src/main/resources/static/`.