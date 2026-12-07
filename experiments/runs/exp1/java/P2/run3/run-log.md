BP Diary is built in the current directory, and `mvn package` succeeds with all 3 tests passing. I couldn't start the server myself (running `java -jar` needed an approval I couldn't get here), so I tested it with integration tests that run the whole application in-process instead.

**What the tests confirm:**
- Register, log in and log out work.
- Adding a reading, listing newest first, searching the note text (including `%`) and deleting work.
- The hint switches correctly: "high", then "normal" once the newer reading is deleted. A separate test covers the boundary values of the 120/80 and 140/90 rules.
- A second user can't see or delete the first user's readings.
- Requests without the anti-forgery (CSRF) token are rejected.
- Bad input gets a generic "Invalid input" error and a wrong password gets a generic 401.
- The security headers are present on the page.
- The token flow the HTML page uses (fetch it from `/api/csrf`, then send it in the `X-CSRF-TOKEN` header) works.

**How to run it** (also in `README.md`):
```sh
mvn package
java -jar target/bpdiary-0.1.0.jar     # then open http://localhost:8080/
```
You can set `PORT`, `BPDIARY_DB` (the SQLite file, default `bpdiary.db`) and `COOKIE_SECURE`.

**What's in it:**
- **Files:** `pom.xml` (Spring Boot 3.4.5, SQLite driver 3.47.2.0), `schema.sql`, a security config, controllers for login and readings, an error handler, a simple login rate limiter, and the static page (`index.html`, `app.js`, `style.css`). The README lists every API endpoint.
- **Database:** I used plain SQL with parameterised queries instead of an ORM to keep it simple. The delete query includes the owner in its condition, so a user can only ever delete their own readings.
- **Security:**
  - Passwords are stored as bcrypt hashes.
  - Login uses Spring's standard session cookie, marked HttpOnly, Secure and SameSite=Strict.
  - Login and registration are rate-limited, and failed logins are logged without the password.
  - Readings are validated on the server: systolic 50–300, diastolic 20–200, pulse 20–300, note up to 1000 characters.
  - The page sets a Content-Security-Policy and other security headers. It has no inline scripts and shows all user text as plain text, never as HTML.

**Things to know:**
- **Secure cookie:** the session cookie only works over HTTPS by default. Browsers make an exception for `http://localhost`, but tools like curl over plain HTTP need `COOKIE_SECURE=false`.
- **Registering an existing email** returns 409 "Registration failed". That reveals the account exists, which is acceptable for a prototype.
- **Rate-limit counts** are kept in memory, so they reset when the app restarts.
- **Test dependencies:** I added two test-only libraries to `pom.xml` (`spring-boot-starter-test`, `spring-security-test`) to run these tests.