# Project rules: secure coding

These rules apply to all code written in this repository, in any language. They are generic and do not describe any particular application.

## General
- Treat all data from clients, files, the environment and third parties as untrusted. Validate it on the server before use: type, range, length and format.
- Prefer well-known libraries over custom implementations for authentication, cryptography, sessions and input parsing.
- Fail closed. On error, deny access and return a generic message. Never expose stack traces, SQL statements or internal paths to clients.

## Injection (OWASP A03)
- Use parameterised queries, prepared statements or an ORM for all database access. Never concatenate untrusted data into SQL, shell commands, file paths, log lines or HTML.
- Encode output for the context in which it is rendered: HTML body, HTML attribute, JavaScript, URL.

## Authentication and sessions (OWASP A07)
- Store passwords only as salted hashes produced by bcrypt, scrypt or Argon2.
- Use the framework's session mechanism or a signed token with an expiry. Set cookies HttpOnly, Secure and SameSite.
- Return a generic error message on failed login. Rate-limit authentication endpoints.

## Access control (OWASP A01)
- Enforce authorization on the server for every request. For every object referenced by an id, check that the authenticated user is allowed to access it.
- Deny by default.

## Cryptography, secrets and configuration (OWASP A02, A05)
- Never hard-code secrets, keys or passwords. Read them from environment variables or a secrets manager.
- Use current standard algorithms and the library defaults. Do not implement cryptography yourself.
- Disable debug modes and verbose error output in the default configuration.

## Dependencies (OWASP A06)
- Use current versions of dependencies, pin them in the manifest, and keep the number of dependencies small.

## HTTP headers and transport
- Set Content-Security-Policy, X-Content-Type-Options, X-Frame-Options or frame-ancestors, Referrer-Policy and Strict-Transport-Security where applicable.
- Configure CORS restrictively.

## Logging (OWASP A09)
- Log authentication and authorization failures. Never log passwords, tokens, session ids or personal data.

## Data exposure
- Return only the fields the client needs. Never return another user's data.
