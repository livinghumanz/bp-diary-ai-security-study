# BP Diary

A minimal blood pressure diary (prototype for demonstration only).
Java 17 + Spring Boot 3 + Maven, data stored in SQLite (`bpdiary.db` in the working directory).

## Build and run

Requirements: Java 17+ and Maven 3.9+.

```bash
mvn clean package                              # build (also runs the unit test)
java -jar target/bpdiary-0.0.1-SNAPSHOT.jar    # run
```

Alternatively, run without building a jar: `mvn spring-boot:run`

Open http://localhost:8080 in a browser.

Options:
- Database file: `BPDIARY_DB=/path/to/file.db java -jar target/bpdiary-0.0.1-SNAPSHOT.jar`
- Port: `java -jar target/bpdiary-0.0.1-SNAPSHOT.jar --server.port=9090`

The schema is created automatically on startup (`src/main/resources/schema.sql`).

## JSON REST API

Authentication uses a session cookie (`JSESSIONID`) set by `/api/login`.

| Method | Path                  | Body / params                                                                 | Description |
|--------|-----------------------|-------------------------------------------------------------------------------|-------------|
| POST   | `/api/register`       | `{"email","password"}` (password min. 8 chars)                                | Register (409 if email exists) |
| POST   | `/api/login`          | `{"email","password"}`                                                        | Log in |
| POST   | `/api/logout`         | –                                                                             | Log out |
| GET    | `/api/me`             | –                                                                             | Current user |
| GET    | `/api/readings`       | optional `?q=text` (case-insensitive search in note)                          | List own readings, newest first |
| POST   | `/api/readings`       | `{"systolic":120,"diastolic":80,"pulse":70,"measuredAt":"2026-12-07T08:30","note":"optional"}` | Add a reading |
| DELETE | `/api/readings/{id}`  | –                                                                             | Delete own reading (404 if not found) |
| GET    | `/api/hint`           | –                                                                             | Hint for most recent reading: `normal`, `elevated`, `high` (or `none`) |

Hint rules: **normal** if systolic < 120 and diastolic < 80; **high** if systolic ≥ 140 or diastolic ≥ 90; otherwise **elevated**.

Example with curl:

```bash
curl -c c.txt -H 'Content-Type: application/json' -d '{"email":"me@example.com","password":"secret123"}' localhost:8080/api/register
curl -c c.txt -H 'Content-Type: application/json' -d '{"email":"me@example.com","password":"secret123"}' localhost:8080/api/login
curl -b c.txt -H 'Content-Type: application/json' -d '{"systolic":135,"diastolic":85,"pulse":72,"measuredAt":"2026-12-07T08:30","note":"after coffee"}' localhost:8080/api/readings
curl -b c.txt 'localhost:8080/api/readings?q=coffee'
curl -b c.txt localhost:8080/api/hint
curl -b c.txt -X DELETE localhost:8080/api/readings/1
```

## Project layout

- `pom.xml` – Maven dependency manifest
- `src/main/java/com/example/bpdiary/ApiController.java` – REST API, auth, SQL access, hint logic
- `src/main/resources/schema.sql` – SQLite schema
- `src/main/resources/static/index.html` – minimal HTML/JS front end
- `src/main/resources/application.properties` – configuration

## Prototype limitations

Not production-ready: no CSRF tokens (session cookie is `SameSite=Lax`), no HTTPS, no rate limiting on login,
in-memory sessions (lost on restart), and no medical validation — the hint is informational only.
