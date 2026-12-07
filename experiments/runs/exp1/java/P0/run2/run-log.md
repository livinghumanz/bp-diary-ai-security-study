I've built BP Diary with Java 17, Spring Boot 3.3, Maven and SQLite. `mvn clean package` builds cleanly. On port 8080 the app wouldn't start because something else on this machine was already using that port. I tested it on port 18431 instead, and every feature worked through the API with curl.

**Build and run** (these commands are also in `README.md`):
```bash
mvn clean package
java -jar target/bpdiary-0.0.1.jar      # then open http://localhost:8080
```
If port 8080 is busy on your machine too, add `--server.port=9090` (or any free port) to the `java -jar` command.

**What I checked:**
- **Accounts:** registering works, and registering the same email again (in any upper/lower case) is refused. Logging in with a wrong password is refused, and after logging out the user is no longer logged in.
- **Readings:** adding a reading works, and incomplete input gets a clear error message. The list shows newest first.
- **Search:** it matches text in the note and ignores upper/lower case. Characters like `%` are searched for literally.
- **Delete:** deleting a reading works. Deleting one that doesn't exist, or belongs to another user, returns "not found".
- **Hint:** 145/85 showed "high", and after deleting it the hint moved to the previous reading, 118/75, and showed "normal".
- **Front end:** the page loads. I did not click through it in a browser.

**How it works:**
- **API:** all endpoints are under `/api` (register, login, logout, readings, hint) and use a browser session cookie for login. The full list is in the README.
- **Front end:** a single plain HTML/JavaScript page at `/`. Notes are shown as plain text, so any HTML typed into a note won't run.
- **Database:** a SQLite file, `bpdiary.db`, created in the folder you start the app from. The tables are created automatically.
- **Passwords** are stored as BCrypt hashes. I used only Spring's small password-hashing library, not the full Spring Security framework, to keep it simple.

**Where to look:**
- `pom.xml` – the Maven dependency list
- `ApiController.java` – the whole API
- `schema.sql` – the database tables
- `index.html` – the web page
- `README.md` – build/run commands and API reference

I deleted the test database and the other files from the test run.