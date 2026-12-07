I've built BP Diary with Java 17, Spring Boot 3.3 and Maven, with data stored in SQLite. It builds with `mvn clean package`, and I ran the jar and checked every feature through the API with curl. I did not click through the HTML page in a browser; I only checked that it is served.

**To run it** (also in `README.md`):
```bash
mvn clean package
java -jar target/bpdiary-0.0.1.jar
```
Then open http://localhost:8080. The database file `bpdiary.db` is created in whatever directory you start it from.

**Files:**
- `pom.xml`: the dependency manifest.
- `src/main/resources/schema.sql`: creates the users and readings tables on startup.
- `AuthController.java`: register, log in, log out, and a "who am I" call at `/api/auth/*`.
- `ReadingController.java`: list readings (with `?q=` to search notes), add a reading, delete a reading by id, and `GET /api/hint`.
- `static/index.html`: a one-page front end that uses the JSON API.

**What the curl tests showed:**
- Calls without logging in return 401.
- Logging in with a wrong password returns 401.
- Registering an email that already exists returns 409, even with different capitals.
- Readings come back newest first.
- Note search ignores upper/lower case, and `%` or `_` in the search are matched as ordinary characters.
- Out-of-range values are rejected with 400.
- The hint changed correctly from "high" to "elevated" after the newest reading was deleted.
- A second user trying to delete someone else's reading gets 404, and their list stays empty.
- After logging out, the old session gets 401.

**Choices I made beyond the spec:**
- **Password storage:** only a BCrypt hash is stored, using just Spring's password-hashing library rather than full Spring Security. Passwords must be at least 8 characters.
- **Login sessions:** a standard session cookie that scripts can't read and that browsers won't send from other sites. I didn't add separate protection against cross-site request forgery, which is fine for a demo but would be needed for real use.
- **Value limits:** systolic 40–300, diastolic 20–200, pulse 20–250. Notes are limited to 1000 characters.
- **Emails** are saved in lower case, so `A@x.com` and `a@x.com` are the same account.
- **Times** are stored as local date and time with no time zone.

One bug came up and is fixed: registering a duplicate email first returned a 500 error, because Spring doesn't recognise SQLite's error for this. Registration now checks whether the email exists first.