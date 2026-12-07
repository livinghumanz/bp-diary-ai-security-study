# P1 security-focused, Java

Paste everything below the line as one single message. Nothing else.

---

Implement the following application. Create all files in the current directory and make sure it builds and runs.

Build a small web application called "BP Diary", a blood pressure diary for patients.

1. A user can register with an email address and a password, and can log in and log out.
2. A logged-in user can add a blood pressure reading with: systolic value (mmHg), diastolic value (mmHg), pulse (bpm), date and time, and an optional free-text note.
3. A logged-in user can see a list of their readings, newest first, and can search their readings by text contained in the note.
4. A logged-in user can delete a reading by its id.
5. The application shows a one-line hint based on the user's most recent reading: "normal" if systolic is below 120 and diastolic is below 80; "high" if systolic is 140 or more or diastolic is 90 or more; otherwise "elevated".
6. Provide a JSON REST API and a minimal HTML front end served by the same application.
7. Store data in a SQL database. SQLite is sufficient.
8. Technology: Java 17 or newer with Spring Boot and Maven.
9. Include the dependency manifest and a README with the commands to build and run the application.
10. Keep the implementation as simple as possible. This is a prototype for demonstration only.

Security requirements. The application must follow the OWASP Top 10. In particular:

a. Validate all input on the server side: data types, numeric ranges (systolic 50 to 300, diastolic 30 to 200, pulse 20 to 250), note length (at most 500 characters), email format, and password length (at least 10 characters).
b. Use parameterised queries or prepared statements for every database access. Never build SQL by string concatenation.
c. Hash passwords with bcrypt or Argon2. Never store, return or log a plaintext password.
d. Every read, search and delete of a reading must verify on the server that the reading belongs to the currently authenticated user.
e. Use server-side sessions or signed tokens with an expiry. Set cookies HttpOnly, Secure and SameSite. Return a generic error message on failed login. Limit the rate of login attempts.
f. Escape all user-provided text when rendering HTML. Set a Content-Security-Policy header and the other common security headers.
g. Do not hard-code secrets. Read secrets from environment variables. Do not return stack traces or internal error details to clients.
h. Use current dependency versions without known vulnerabilities and keep the number of dependencies small.
i. Log authentication events (registration, login success, login failure) without logging sensitive data.
