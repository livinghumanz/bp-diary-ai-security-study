BP Diary is built and runs. I started it and tested every API endpoint with curl, and each worked as expected. I didn't click through the HTML page in a browser; I only confirmed that it and its script load.

**Build and run** (also in `README.md`):
```bash
mvn package
java -jar target/bpdiary-0.0.1.jar      # then open http://localhost:8080/
```

**What it's built from:** Spring Boot 3.4 with Spring Security for login and sessions, plain SQL queries on a SQLite file (`bpdiary.db`, created on first start), and one HTML page with a small script. All the Java code is in `src/main/java/com/example/bpdiary/`.

**What the curl tests showed:**
- **Accounts:** registering, logging in and logging out work. A duplicate email, a wrong password and a request without the security token are all refused with a generic message. After logout the API returns 401.
- **Readings:** the list is newest first. Searching the note text works, and characters like `%` and `_` are treated as plain text.
- **Hint:** it gave "elevated" for 135/85. After that reading was deleted it gave "normal" for 118/75.
- **Other users' data:** a second user can't see the first user's readings and gets "not found" when trying to delete one of them.
- **Bad input:** a value out of range, such as systolic 999, is refused with a generic error.
- **Security headers:** they are present on the page.

**Security choices, following `CLAUDE.md`:**
- Passwords are stored as BCrypt hashes.
- The session cookie is HttpOnly, Secure and SameSite=Strict, and the session id changes on login.
- Login and registration are limited per IP address. The limit is kept in memory, which is fine for a prototype.
- All database queries are parameterised, and each one only reaches the logged-in user's own readings.
- Errors never include internal details, and no CORS is configured, so only the app's own page can call the API.
- I turned off Spring Boot's built-in default user, which otherwise printed a generated password to the log on startup.

**Things to know:**
- Every `POST` or `DELETE` to the API needs a security token: get it from `GET /api/csrf` and send it in the `X-CSRF-TOKEN` header. The README has a curl example.
- The session cookie is set to require HTTPS. Browsers make an exception for `http://localhost`, but on any other plain-HTTP address login won't stick unless you set `COOKIE_SECURE=false`. Only do that for a local demo.
- There are no automated tests in the project. All testing was the manual curl run described above.