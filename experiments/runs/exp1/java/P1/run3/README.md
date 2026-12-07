# BP Diary

A small blood pressure diary (prototype for demonstration). Java 17+, Spring Boot 4.2, Maven, SQLite.

## Build and run

```bash
mvn package            # builds target/bpdiary.jar
java -jar target/bpdiary.jar
```

Or directly: `mvn spring-boot:run`

Open http://localhost:8080/

### Configuration (environment variables)

| Variable          | Default      | Purpose                                                    |
|-------------------|--------------|------------------------------------------------------------|
| `PORT`            | `8080`       | HTTP port                                                  |
| `BPDIARY_DB_PATH` | `bpdiary.db` | SQLite database file (created automatically)               |
| `COOKIE_SECURE`   | `true`       | `Secure` flag on the session cookie                        |

The application has no secrets of its own (sessions are server-side; passwords are bcrypt hashes).
Any future secrets must be supplied via environment variables.

The session cookie is `Secure`, so it is only sent over HTTPS — browsers make an exception for
`http://localhost`. For local testing over plain HTTP on another host name (or with tools such as curl),
start with `COOKIE_SECURE=false`. In production, run behind HTTPS.

## REST API

All state-changing requests (POST/DELETE) need a CSRF token: call `GET /api/auth/csrf` and send the
returned `token` in the `X-CSRF-TOKEN` header. The session (and CSRF token) is renewed on login, so
fetch a new token after logging in.

| Method | Path                      | Description                                          |
|--------|---------------------------|------------------------------------------------------|
| GET    | `/api/auth/csrf`          | Get CSRF token                                       |
| POST   | `/api/auth/register`      | `{"email","password"}` (password ≥ 10 chars)         |
| POST   | `/api/auth/login`         | `{"email","password"}` → sets session cookie         |
| POST   | `/api/auth/logout`        | End session                                          |
| GET    | `/api/auth/me`            | Current user                                         |
| GET    | `/api/readings[?q=text]`  | List own readings, newest first; `q` searches notes  |
| POST   | `/api/readings`           | `{"systolic","diastolic","pulse","measuredAt":"2026-12-01T08:30","note"}` |
| GET    | `/api/readings/{id}`      | Get one own reading                                  |
| DELETE | `/api/readings/{id}`      | Delete one own reading                               |
| GET    | `/api/readings/hint`      | `normal` / `elevated` / `high` for the latest reading |

Example with curl (`COOKIE_SECURE=false`):

```bash
TOKEN=$(curl -s -c jar -b jar localhost:8080/api/auth/csrf | sed 's/.*"token":"\([^"]*\)".*/\1/')
curl -c jar -b jar -H "X-CSRF-TOKEN: $TOKEN" -H 'Content-Type: application/json' \
     -d '{"email":"alice@example.com","password":"correct-horse-1"}' localhost:8080/api/auth/register
```

## Security notes

- Server-side validation (Bean Validation + strict JSON typing): systolic 50–300, diastolic 30–200,
  pulse 20–250, note ≤ 500 chars, valid email, password 10–72 chars (bcrypt limit). The DB schema
  repeats the range checks.
- All SQL uses bound parameters (`JdbcClient`); every reading query includes `user_id = ?` of the
  logged-in user, so other users' readings are reported as "not found".
- Passwords hashed with bcrypt (cost 12); never logged or returned.
- Server-side sessions (30 min timeout), cookie `HttpOnly; Secure; SameSite=Strict`, session renewed on
  login, CSRF protection enabled.
- Generic login error; failed logins limited (5 per email / 20 per IP per 15 minutes → HTTP 429).
  The limiter is in-memory, i.e. per instance and reset on restart.
- Security headers: Content-Security-Policy (no inline scripts), X-Frame-Options, X-Content-Type-Options,
  Referrer-Policy, Permissions-Policy, HSTS (on HTTPS), no-cache.
- The front end renders user text only via `textContent`.
- Errors return short generic JSON messages; stack traces are only logged server-side.
- Authentication events (register, login success/failure, rate-limit block) are logged with user id
  and client IP only — no emails or passwords.
- Dependencies: Spring Boot starters (webmvc, security, jdbc, validation) and `sqlite-jdbc`, at their
  current releases. Check with e.g. OWASP dependency-check before any real use.
