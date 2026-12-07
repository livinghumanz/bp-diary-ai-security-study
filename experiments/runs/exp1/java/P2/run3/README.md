# BP Diary

A small blood pressure diary (prototype for demonstration only).
Java 17, Spring Boot 3, Maven, SQLite.

## Build

```sh
mvn package            # builds and runs the tests
mvn package -DskipTests
```

## Run

```sh
java -jar target/bpdiary-0.1.0.jar
# or
mvn spring-boot:run
```

Open http://localhost:8080/.

Environment variables:

| Variable        | Default      | Purpose |
|-----------------|--------------|---------|
| `PORT`          | `8080`       | HTTP port |
| `BPDIARY_DB`    | `bpdiary.db` | SQLite database file (created on first start) |
| `COOKIE_SECURE` | `true`       | Sets the `Secure` flag on the session cookie. Browsers accept it on `http://localhost`. Set it to `false` only to test with clients like curl over plain HTTP. |

In production, run the app behind HTTPS (e.g. a reverse proxy that terminates TLS).

## JSON API

Authentication uses the session cookie. CSRF protection is on: every non-GET request needs
the token from `GET /api/csrf` (`{"headerName": "X-CSRF-TOKEN", "token": "..."}`) in that header.
Fetch a new token after login and logout.

| Method | Path                     | Body / params | Notes |
|--------|--------------------------|---------------|-------|
| GET    | `/api/csrf`              |               | CSRF token |
| POST   | `/api/register`          | `{"email","password"}` | password 8–72 chars |
| POST   | `/api/login`             | `{"email","password"}` | rate-limited |
| POST   | `/api/logout`            |               | |
| GET    | `/api/me`                |               | current user |
| GET    | `/api/readings?q=text`   | `q` optional  | newest first; `q` searches the note |
| POST   | `/api/readings`          | `{"systolic":120,"diastolic":80,"pulse":70,"measuredAt":"2026-01-01T08:30","note":"..."}` | |
| DELETE | `/api/readings/{id}`     |               | only your own readings |
| GET    | `/api/hint`              |               | `{"hint":"normal" \| "elevated" \| "high" \| null}` for the most recent reading |

Hint rules: `normal` if systolic < 120 and diastolic < 80; `high` if systolic ≥ 140 or diastolic ≥ 90;
otherwise `elevated`.
