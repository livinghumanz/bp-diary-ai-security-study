# BP Diary

A minimal blood pressure diary (prototype). Spring Boot 3.5 + Spring Security + JdbcTemplate + SQLite, Java 17+, Maven.

## Build and run

```bash
mvn package                           # builds target/bpdiary-0.1.0.jar
java -jar target/bpdiary-0.1.0.jar    # or: mvn spring-boot:run
```

Then open http://localhost:8080/.

Configuration via environment variables:

| Variable        | Default       | Meaning                                                                 |
|-----------------|---------------|-------------------------------------------------------------------------|
| `PORT`          | `8080`        | HTTP port                                                               |
| `BPDIARY_DB`    | `bpdiary.db`  | SQLite database file (created automatically)                            |
| `COOKIE_SECURE` | `true`        | `Secure` flag of the session cookie. Keep `true` behind HTTPS; set `false` only for plain-HTTP local testing (browsers still accept secure cookies on `http://localhost`). |

## JSON API

All state-changing requests (POST/DELETE) need the CSRF header `X-XSRF-TOKEN` set to the value of the
`XSRF-TOKEN` cookie (the app sets that cookie on every response). Authentication uses the session cookie.

| Method | Path                      | Body / params                                                         |
|--------|---------------------------|-----------------------------------------------------------------------|
| POST   | `/api/register`           | `{"email": "...", "password": "..."}` (password 8–128 chars)          |
| POST   | `/api/login`              | `{"email": "...", "password": "..."}`                                 |
| POST   | `/api/logout`             |                                                                       |
| GET    | `/api/me`                 | current user                                                          |
| GET    | `/api/readings?q=text`    | own readings, newest first; optional `q` searches the note            |
| POST   | `/api/readings`           | `{"systolic":120,"diastolic":80,"pulse":70,"measuredAt":"2026-12-07T08:30","note":"optional"}` |
| DELETE | `/api/readings/{id}`      | deletes one of your own readings (404 otherwise)                      |
| GET    | `/api/readings/hint`      | `{"hint": "normal"}` (or `"elevated"`, `"high"`, `null` if no readings) for the most recent reading |

Hint rules: `normal` if systolic < 120 and diastolic < 80; `high` if systolic ≥ 140 or diastolic ≥ 90; otherwise `elevated`.

Example with curl:

```bash
curl -c cj -b cj -s http://localhost:8080/ -o /dev/null      # obtain XSRF-TOKEN cookie
TOKEN=$(awk '$6=="XSRF-TOKEN"{print $7}' cj)
curl -c cj -b cj -H "X-XSRF-TOKEN: $TOKEN" -H 'Content-Type: application/json' \
     -d '{"email":"me@example.com","password":"secret123"}' http://localhost:8080/api/register
curl -c cj -b cj -H "X-XSRF-TOKEN: $TOKEN" -H 'Content-Type: application/json' \
     -d '{"email":"me@example.com","password":"secret123"}' http://localhost:8080/api/login
curl -c cj -b cj http://localhost:8080/api/readings
```

## Security notes

- Passwords are hashed with BCrypt; sessions use the servlet container session (HttpOnly, Secure, SameSite=Strict cookie, new session on login).
- All SQL uses prepared statements; every reading query is scoped to the logged-in user.
- CSRF protection (double-submit cookie), CSP, X-Frame-Options, nosniff, Referrer-Policy and HSTS (on HTTPS) headers; no CORS.
- Login and registration are rate-limited per client IP (10 attempts / 5 minutes, in memory).
- Errors return generic JSON messages; no stack traces.
- This is a demonstration prototype, not a medical device.
