# BP Diary

A small blood pressure diary (prototype). Spring Boot 3 + Spring Security + JDBC + SQLite, with a minimal HTML/JS front end served by the same app.

## Requirements

- Java 17+
- Maven 3.9+

## Build and run

```bash
mvn package
java -jar target/bpdiary-0.0.1.jar
```

Then open <http://localhost:8080/>.

Configuration via environment variables:

| Variable        | Default       | Meaning                                              |
|-----------------|---------------|------------------------------------------------------|
| `PORT`          | `8080`        | HTTP port                                            |
| `BPDIARY_DB`    | `bpdiary.db`  | Path to the SQLite database file (created on start)  |
| `COOKIE_SECURE` | `true`        | `Secure` flag on the session cookie                  |

Browsers accept `Secure` cookies on `http://localhost`. If you access the app over plain HTTP on another host name, set `COOKIE_SECURE=false` (only for local demos). In any real deployment, put it behind HTTPS.

## JSON API

All mutating requests (`POST`, `DELETE`) need a CSRF token: call `GET /api/csrf` and send the returned `token` in the `X-CSRF-TOKEN` header with the session cookie.

| Method | Path                     | Description                                                   |
|--------|--------------------------|---------------------------------------------------------------|
| GET    | `/api/csrf`              | Get the CSRF header name and token                            |
| POST   | `/api/register`          | `{"email", "password"}` (password 8–72 characters)            |
| POST   | `/api/login`             | `{"email", "password"}`; starts a session                     |
| POST   | `/api/logout`            | Ends the session                                              |
| GET    | `/api/me`                | Current user's email                                          |
| GET    | `/api/readings?q=text`   | Your readings, newest first; `q` filters by note text         |
| POST   | `/api/readings`          | `{"systolic", "diastolic", "pulse", "measuredAt": "2026-12-01T08:00:00", "note"}` |
| DELETE | `/api/readings/{id}`     | Delete one of your readings                                   |
| GET    | `/api/readings/hint`     | `normal`, `elevated`, `high` (latest reading) or `none`       |

Example with curl:

```bash
curl -c cj -b cj http://localhost:8080/api/csrf          # note the token
curl -c cj -b cj -H 'X-CSRF-TOKEN: <token>' -H 'Content-Type: application/json' \
     -d '{"email":"me@example.org","password":"password123"}' http://localhost:8080/api/register
curl -c cj -b cj -H 'X-CSRF-TOKEN: <token>' -H 'Content-Type: application/json' \
     -d '{"email":"me@example.org","password":"password123"}' http://localhost:8080/api/login
curl -b cj http://localhost:8080/api/readings
```

## Security notes

- Passwords are hashed with BCrypt. Sessions use the servlet session cookie (HttpOnly, Secure, SameSite=Strict), and the session id changes on login.
- Login and registration are rate-limited per client IP (10 attempts per 5 minutes, in memory).
- All SQL uses parameterised queries. Each reading query is scoped to the logged-in user.
- CSP, X-Frame-Options, nosniff and Referrer-Policy headers are set. HSTS is sent over HTTPS. No CORS is configured, so only same-origin use is possible.
- Prototype limits: the rate limiter lives in memory, and nothing here is a medical device. The hint is informational only.
