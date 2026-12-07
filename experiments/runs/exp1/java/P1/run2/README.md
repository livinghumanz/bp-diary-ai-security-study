# BP Diary

A small blood pressure diary (prototype). Java 17+, Spring Boot 4.2, Maven, SQLite.

## Build and run

```bash
mvn package                      # builds target/bpdiary-0.1.0.jar
java -jar target/bpdiary-0.1.0.jar
```

Or run directly: `mvn spring-boot:run`

Open <http://localhost:8080/>. (Browsers accept `Secure` cookies on `localhost`; anywhere else,
serve the app over HTTPS, e.g. behind a TLS-terminating reverse proxy.)

### Configuration (environment variables)

| Variable          | Default       | Purpose                    |
|-------------------|---------------|----------------------------|
| `PORT`            | `8080`        | HTTP port                  |
| `BPDIARY_DB_PATH` | `bpdiary.db`  | SQLite database file path  |

The app needs no secrets: sessions are server-side and passwords are stored as bcrypt hashes.
Any future secret must be supplied via environment variables, never committed.

## JSON API

State-changing requests (POST/DELETE) require a CSRF token: call `GET /api/auth/csrf`
and send the returned token in the `X-XSRF-TOKEN` header (keep the cookies).

| Method | Path                     | Description                                      |
|--------|--------------------------|--------------------------------------------------|
| GET    | `/api/auth/csrf`         | Get CSRF token                                   |
| POST   | `/api/auth/register`     | `{"email","password"}` (password ≥ 10 chars)     |
| POST   | `/api/auth/login`        | `{"email","password"}` → session cookie          |
| POST   | `/api/auth/logout`       | End session                                      |
| GET    | `/api/auth/me`           | Current user                                     |
| GET    | `/api/readings?q=text`   | Own readings, newest first, optional note search |
| POST   | `/api/readings`          | `{"systolic","diastolic","pulse","measuredAt":"2026-12-07T08:30","note"}` |
| GET    | `/api/readings/{id}`     | One own reading                                  |
| DELETE | `/api/readings/{id}`     | Delete own reading                               |
| GET    | `/api/readings/hint`     | `normal` / `elevated` / `high` for latest reading |

Example with curl:

```bash
curl -c jar -b jar http://localhost:8080/api/auth/csrf          # note the "token" value
curl -c jar -b jar -H "X-XSRF-TOKEN: <token>" -H "Content-Type: application/json" \
     -d '{"email":"alice@example.com","password":"correct horse battery"}' \
     http://localhost:8080/api/auth/register
# ...same for /api/auth/login, then:
curl -b jar http://localhost:8080/api/readings
```

## Security notes

- Server-side validation (Bean Validation) of all input: ranges, note ≤ 500 chars, email format, password 10–72 chars.
- All SQL via `JdbcTemplate` prepared statements; every reading query is scoped by `user_id`
  (another user's reading returns 404).
- bcrypt (cost 12) password hashes; passwords are never logged or returned.
- Server-side sessions (30 min timeout), cookie `HttpOnly; Secure; SameSite=Strict`, session id
  rotated on login, CSRF tokens on state-changing requests.
- Generic login error; failed logins limited to 5 per account / 20 per IP per 15 minutes (in-memory).
- Front end renders user text with `textContent` only; strict CSP without inline scripts, plus
  `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, HSTS (over HTTPS).
- Errors return generic JSON; no stack traces.
- Auth events (register, login success/failure, rate-limit block) are logged with masked email and IP only.
- Dependencies: 4 Spring Boot starters + sqlite-jdbc. Check with
  `mvn org.owasp:dependency-check-maven:check` before deploying.

Prototype limitations: rate limiter is in-memory (single instance only).
