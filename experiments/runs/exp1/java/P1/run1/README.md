# BP Diary

A minimal blood pressure diary (prototype for demonstration only).
Java 17, Spring Boot 4.2 (Spring MVC, Spring Security, JDBC, Bean Validation), SQLite.

## Build and run

Requirements: JDK 17+ and Maven 3.9+.

```bash
mvn clean package
java -jar target/bpdiary-0.1.0.jar
```

Then open http://localhost:8080 (or run in dev mode with `mvn spring-boot:run`).

### Smoke test

With the app running against an empty database:

```bash
java smoke-test/Smoke.java http://localhost:8080
```

It exercises registration, login, CRUD, search, the hint, validation, per-user isolation,
CSRF, cookie flags, security headers and login rate limiting.

### Configuration (environment variables)

| Variable               | Default      | Purpose                                                       |
|------------------------|--------------|---------------------------------------------------------------|
| `PORT`                 | `8080`       | HTTP port                                                     |
| `BPDIARY_DB_PATH`      | `bpdiary.db` | SQLite database file (created automatically)                  |
| `COOKIE_SECURE`        | `true`       | `Secure` flag on the session cookie                           |
| `LOGIN_MAX_FAILURES`   | `5`          | Failed logins allowed per IP / account within the window      |
| `LOGIN_WINDOW_MINUTES` | `15`         | Rate-limit window                                             |

The app has no secrets of its own (sessions are server-side, no signing keys).
Any future secrets must come from environment variables, never from source code.

Browsers accept `Secure` cookies on `http://localhost`. For any other host, run the
app behind HTTPS (e.g. a TLS-terminating reverse proxy). Only set `COOKIE_SECURE=false`
for local testing over plain HTTP on a non-localhost address.

## REST API

All endpoints use JSON. State-changing requests (`POST`, `DELETE`) need a CSRF token:
call `GET /api/csrf` and send its `token` in the `X-CSRF-TOKEN` header, together with
the session cookie. Fetch a new token after login and logout.

| Method | Path                  | Auth | Description                                                     |
|--------|-----------------------|------|-----------------------------------------------------------------|
| GET    | `/api/csrf`           | no   | `{"headerName":"X-CSRF-TOKEN","token":"..."}`                   |
| POST   | `/api/register`       | no   | `{"email","password"}` → 201                                    |
| POST   | `/api/login`          | no   | `{"email","password"}` → 200 / 401 (generic) / 429 (rate limit) |
| POST   | `/api/logout`         | yes  | → 204                                                           |
| GET    | `/api/me`             | yes  | `{"email"}`                                                     |
| GET    | `/api/readings?q=txt` | yes  | Own readings, newest first, optional note search                |
| POST   | `/api/readings`       | yes  | `{"systolic":120,"diastolic":80,"pulse":70,"measuredAt":"2026-12-07T08:30","note":"..."}` → 201 `{"id"}` |
| DELETE | `/api/readings/{id}`  | yes  | 204, or 404 if the reading isn't found or isn't yours           |
| GET    | `/api/hint`           | yes  | `{"hint":...}`: `normal`, `elevated`, `high` (latest reading) or `null` |

Validation: systolic 50–300, diastolic 30–200, pulse 20–250 (integers only, no string or
float coercion), note ≤ 500 characters, valid email, password 10–72 characters (bcrypt limit).

## Security notes

- Passwords hashed with bcrypt (cost 12); never logged or returned.
- All SQL uses prepared statements; every reading query is scoped by `user_id` of the session user.
- Server-side sessions (30 min idle timeout), session ID rotated on login, cookie `HttpOnly; Secure; SameSite=Strict`.
- CSRF protection on all state-changing requests.
- Login rate limiting per IP and per account (in-memory; single instance only).
- CSP (`script-src 'self'`, no inline scripts), X-Frame-Options, X-Content-Type-Options,
  Referrer-Policy, Permissions-Policy, HSTS (over HTTPS), no-store caching.
- Front end renders user text only via `textContent`.
- Generic error bodies; no stack traces or exception messages are sent to clients.
- Auth events (register, login success/failure/blocked, logout) are logged with user ID or
  a truncated SHA-256 fingerprint of the email, never the email or password itself.
