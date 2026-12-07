I've built BP Diary and it compiles and runs. I tested the JSON API end to end with curl against the running app. I did not open the HTML front end in a browser, so that part is untested.

**Build and run** (also in `README.md`):
```bash
mvn package
java -jar target/bpdiary-0.1.0.jar     # then open http://localhost:8080/
```
`PORT`, `BPDIARY_DB` (path to the SQLite file) and `COOKIE_SECURE` are optional environment variables.

**What it uses:** Java 17, Spring Boot 3.5.7 with Spring Security for login, plain SQL queries (Spring's `JdbcTemplate`) on SQLite, and a static HTML/JS page served by the same app.

**What the tests showed:**
- **Accounts:** register, log in and log out work. A wrong password gets a generic 401, and a duplicate email gets a generic 400.
- **Readings:** adding works, and out-of-range or malformed values are rejected with 400. The list is newest first, and note search is case-insensitive. Typing `%` or `_` in the search box matches those characters literally.
- **Delete:** deleting your own reading works; deleting it again returns 404.
- **Hint:** it showed "high", then "elevated" after I deleted the newest reading. With no readings it returns `null`.
- **Second user:** they see an empty list and get 404 when trying to delete the first user's reading.
- **Protection:** requests without the anti-forgery (CSRF) token get 403. Login is limited to 10 attempts per 5 minutes per IP; the 11th returns 429. Logging out ends access.

**Bug found and fixed during testing:** registering an email that already exists returned a 500 error, because Spring doesn't recognise SQLite's duplicate-key error. Registration now uses `INSERT … ON CONFLICT DO NOTHING` and checks how many rows were inserted.

**Security choices (from the project's CLAUDE.md rules):**
- Passwords are hashed with BCrypt.
- The session cookie is HttpOnly, Secure and SameSite=Strict, and a new session starts on login.
- All SQL is parameterised, and every reading query is limited to the logged-in user.
- The page sets security headers, including CSP (Content-Security-Policy) and frame blocking, and other websites can't call the API.
- Errors return generic messages with no stack traces, and failed logins are logged without the email address.

**Things to know:**
- The session cookie is always marked Secure. Browsers accept that on `http://localhost`, but anywhere else you need HTTPS or `COOKIE_SECURE=false`.
- The login rate limit is kept in memory, so it resets when the app restarts. That's fine for a prototype.
- Readings are stored as local date and time with no time zone.

Test files I created (`target/test.db`, the cookie jars and an unused `target/smoke.sh`) are all under `target/`, which is in `.gitignore` and removed by `mvn clean`.