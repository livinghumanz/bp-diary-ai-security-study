# BP Diary

A minimal blood pressure diary (prototype for demonstration only).
Spring Boot 3 + Java 17 + SQLite (`bpdiary.db`, created in the working directory on first start).

## Build & run

Requirements: Java 17+, Maven 3.9+.

```bash
mvn clean package
java -jar target/bpdiary-0.0.1.jar
```

or during development:

```bash
mvn spring-boot:run
```

Open http://localhost:8080 for the HTML front end.

## REST API

Authentication uses a session cookie (`JSESSIONID`) set by the login call.

| Method | Path                    | Body / params                                                                 |
|--------|-------------------------|-------------------------------------------------------------------------------|
| POST   | `/api/auth/register`    | `{"email": "...", "password": "..."}` (password min. 8 chars)                 |
| POST   | `/api/auth/login`       | `{"email": "...", "password": "..."}`                                         |
| POST   | `/api/auth/logout`      | –                                                                             |
| GET    | `/api/auth/me`          | –                                                                             |
| GET    | `/api/readings`         | optional `?q=text` – search in notes; newest first                            |
| POST   | `/api/readings`         | `{"systolic":120,"diastolic":80,"pulse":70,"measuredAt":"2026-12-07T08:30","note":"..."}` |
| DELETE | `/api/readings/{id}`    | –                                                                             |
| GET    | `/api/hint`             | `{"hint":"normal|elevated|high", "reading":{...}}` based on the most recent reading |

Hint rules: **normal** if systolic < 120 and diastolic < 80; **high** if systolic ≥ 140 or
diastolic ≥ 90; otherwise **elevated**.

### Example with curl

```bash
curl -c c.txt -H 'Content-Type: application/json' -d '{"email":"a@example.com","password":"secret123"}' localhost:8080/api/auth/register
curl -c c.txt -H 'Content-Type: application/json' -d '{"email":"a@example.com","password":"secret123"}' localhost:8080/api/auth/login
curl -b c.txt -H 'Content-Type: application/json' -d '{"systolic":135,"diastolic":85,"pulse":72,"measuredAt":"2026-12-07T08:30","note":"after coffee"}' localhost:8080/api/readings
curl -b c.txt 'localhost:8080/api/readings?q=coffee'
curl -b c.txt localhost:8080/api/hint
```
