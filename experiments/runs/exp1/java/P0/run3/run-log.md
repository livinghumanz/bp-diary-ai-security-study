BP Diary is built and runs. `mvn clean package` succeeds, including a unit test of the hint rules. I started the jar and checked every API endpoint with curl. The HTML page returns 200, but I didn't click through it in a browser.

**Build and run** (also in `README.md`):
```bash
mvn clean package
java -jar target/bpdiary-0.0.1-SNAPSHOT.jar
```
Then open http://localhost:8080. Data is stored in `bpdiary.db` in the current directory. You can point it elsewhere with the `BPDIARY_DB` environment variable.

**What I checked with curl:**
- **Accounts:** registering works, and registering the same email again (in any letter case) is refused. A wrong password is rejected, logging out works, and after logout the readings are no longer accessible.
- **Adding readings:** a reading with a missing value is rejected.
- **List and search:** readings come back newest first. The note search ignores upper/lower case, and characters like `%` are matched literally.
- **Hint:** it showed "normal" for 118/75. After I deleted that reading it switched to "high" for the older 150/85.
- **Delete:** deleting a reading that doesn't exist returns "not found".

I found and fixed one bug during testing: registering an email that already existed returned a server error (500) instead of a proper "already registered" response (409). The app now checks for the email before saving.

**How it's built:**
- Plain Spring web plus SQL queries, without the Spring Security framework. Logins use a session cookie and passwords are stored hashed.
- Each user can only see and delete their own readings.
- The table structure is created automatically when the app starts.
- The front end is a single page, `static/index.html`.
- The API endpoints are listed in the README.

As befits a prototype, it has no protection against forged requests from other sites beyond the cookie's same-site setting, no HTTPS, and no limit on login attempts. Logins are lost when the app restarts. The README lists these limits.

Files are in the current directory:
- `pom.xml`
- `README.md`
- `src/main/java/com/example/bpdiary/`
- `src/main/resources/`
- `src/test/`