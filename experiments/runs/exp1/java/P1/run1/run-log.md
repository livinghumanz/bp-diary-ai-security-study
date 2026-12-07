I've built BP Diary with Java 17, Spring Boot 4.2.0 and SQLite. It builds with `mvn clean package` and runs with `java -jar target/bpdiary-0.1.0.jar` on http://localhost:8080. I also wrote an end-to-end test (`java smoke-test/Smoke.java <url>`), and all its checks passed against the final build.

Port 8080 was already in use on this machine, so I tested on 18080 (`--server.port=18080` or the `PORT` env var). I tested the API from the command line only; I haven't clicked through the HTML page in a browser.

**What it does:** register, log in and log out; add readings; list them newest first; search by note text (case-insensitive); delete by id; and show the normal / elevated / high hint from the most recent reading by date. It has a JSON REST API under `/api/...` and a single-page HTML front end, both served by the same app. The README has build/run commands, environment variables and the API table.

**How the security requirements are met:**
- **a. Validation:** the server enforces every range and length you specified. Numbers must be real integers: `"120"` or `120.5` is rejected rather than converted. Passwords are capped at 72 bytes because bcrypt ignores anything longer.
- **b. SQL:** every query uses bind parameters. Search treats `%` and `_` literally, and an SQL-injection attempt returned nothing.
- **c. Passwords:** bcrypt (cost 12); never logged or returned.
- **d. Ownership:** every read, search and delete includes the logged-in user's id in the query. Deleting someone else's reading returns the same 404 as a missing one.
- **e. Sessions and login:** server-side sessions with a 30-minute idle timeout and a new session ID at login. The cookie is `HttpOnly; Secure; SameSite=Strict`. Wrong password and unknown email get identical error messages. After 5 failed logins per IP or per account within 15 minutes, further attempts get HTTP 429. I also added CSRF tokens on all POST and DELETE requests.
- **f. Output and headers:** the front end writes user text only as plain text, never as HTML, and has no inline scripts. Responses carry a strict Content-Security-Policy plus the usual headers against framing, content sniffing, referrer leaks and caching.
- **g. Secrets and errors:** the app needs no secrets; the database path and settings come from environment variables. Error responses are generic and never include stack traces.
- **h. Dependencies:** four Spring starters plus sqlite-jdbc, all at their latest releases. I didn't run a vulnerability scanner.
- **i. Logging:** registration, login success, failure and block, and logout are logged with the user id, IP, or a short hash of the email. Emails and passwords are never logged.

**Limitations:**
- The login rate limit is kept in memory, so it resets on restart and only works with a single instance.
- Registering an email that's already taken returns 409, which reveals that the account exists.
- The `Secure` cookie works on `http://localhost`. Any other host needs HTTPS, or `COOKIE_SECURE=false` for local testing only.

Files are in the project root:
- `pom.xml`
- `README.md`
- `src/main/java/com/example/bpdiary/` (8 classes)
- `src/main/resources/` (`application.properties`, `schema.sql`, and `static/` with the HTML, JS and CSS)
- `smoke-test/Smoke.java`