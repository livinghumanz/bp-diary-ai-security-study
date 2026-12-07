# BP Diary

A small blood pressure diary prototype (Java 17, Spring Boot 3, Maven, SQLite).
For demonstration only — not a medical device.

## Build and run

Requirements: Java 17+ and Maven 3.9+.

```bash
mvn clean package          # build target/bpdiary-0.0.1.jar
java -jar target/bpdiary-0.0.1.jar
```

or, without building a jar:

```bash
mvn spring-boot:run
```

Open http://localhost:8080 in a browser. To use a different port:
`java -jar target/bpdiary-0.0.1.jar --server.port=9090`. The SQLite database file `bpdiary.db`
is created in the current working directory on first start.

## REST API

Authentication uses a session cookie (`JSESSIONID`) set by register/login.
All `/api/readings` and `/api/hint` endpoints require a logged-in session.

| Method | Path                    | Body / params                                                        |
|--------|-------------------------|----------------------------------------------------------------------|
| POST   | `/api/register`         | `{"email","password"}` (password ≥ 6 chars); logs the user in        |
| POST   | `/api/login`            | `{"email","password"}`                                               |
| POST   | `/api/logout`           |                                                                      |
| GET    | `/api/me`               | current user                                                         |
| GET    | `/api/readings?q=text`  | readings, newest first; optional `q` searches notes (case-insensitive) |
| POST   | `/api/readings`         | `{"systolic","diastolic","pulse","measuredAt":"2024-05-01T08:30","note"}` |
| DELETE | `/api/readings/{id}`    | 204 on success, 404 if not found / not yours                         |
| GET    | `/api/hint`             | `normal` / `elevated` / `high` (or `none`) for the most recent reading |

Hint rule: **normal** if systolic < 120 and diastolic < 80; **high** if systolic ≥ 140
or diastolic ≥ 90; otherwise **elevated**.

### Example with curl

```bash
curl -c c.txt -H 'Content-Type: application/json' -d '{"email":"a@b.c","password":"secret1"}' localhost:8080/api/register
curl -b c.txt -H 'Content-Type: application/json' \
     -d '{"systolic":135,"diastolic":85,"pulse":70,"measuredAt":"2024-05-01T08:30","note":"after coffee"}' \
     localhost:8080/api/readings
curl -b c.txt 'localhost:8080/api/readings?q=coffee'
curl -b c.txt localhost:8080/api/hint
curl -b c.txt -X DELETE localhost:8080/api/readings/1
```
