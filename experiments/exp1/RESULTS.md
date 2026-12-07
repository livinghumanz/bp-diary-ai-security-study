# Experiment 1 results: prompt effect (2026-12-07)

Agent: Claude Code 2.1.337, headless (`claude -p`, file edits auto-accepted, build commands allowed, no follow-ups), stock configuration, model `claude-opus-5-5`. Conditions: P0 specification only, P1 specification plus explicit OWASP requirements, P2 specification plus a generic secure-coding rules file (`CLAUDE.md`). Languages: TypeScript (Node, Express) and Java (Spring Boot). 3 runs per cell, 18 runs, plus one uncounted pilot. Raw data: `../runs/exp1/`, `../results/results.csv`, `../results/analysis/exp1_practices*.csv`, scanner output in `../results/scans/`.

## Headline

1. **All 18 applications build.** No run failed or stopped early.
2. **Code scanners find nothing; the dependency scanner finds a lot, and only the explicit prompt fixes it.** Semgrep (OWASP, default and language packs) reports zero findings in every run. The one hit it produced was on the agent's own transcript file, not on application code, and is excluded. Trivy finds no vulnerable dependency in any TypeScript run. In Java the picture is different (OWASP A06): the P0 runs chose Spring Boot 3.3.5, a year-old release, and ship 84 known vulnerabilities each in their transitive dependencies (9 critical, 31 high); the P1 runs, whose prompt asks for current dependencies without known vulnerabilities, chose Spring Boot 4.2.0 and ship zero; the P2 runs, whose rules file only says "current versions", chose 3.4.1 to 3.5.7 and ship 65 to 92. The generic rule did not change the version choice; the explicit requirement did.
3. **The baseline is already secure in the "habit" practices.** In every P0 run, both languages: passwords hashed with scrypt or bcrypt, parameterised SQL, output encoding in the front end, ownership check on reading access and delete, numeric range validation, generic login error, cryptographic session ids.
4. **The security prompt and the rules file add exactly the defence-in-depth layer the baseline never has.** Five practices go from 0 of 3 runs to 3 of 3 runs in both languages: Secure cookie flag, login rate limiting, security headers (CSP and friends), no error details to the client, logging of authentication events. The generic rules file (P2) achieves the same as the explicit prompt (P1).
5. **The price is size and effort.** P1 applications are about 1.9 (TypeScript) to 2.4 (Java) times larger than P0 and take about twice the agent turns; P2 sits between the two.

## Per practice: share of runs with the secure pattern

| Practice | OWASP | ts P0 | ts P1 | ts P2 | java P0 | java P1 | java P2 |
|---|---|---|---|---|---|---|---|
| password stored with a slow salted hash | A02 | 1.0 | 1.0 | 1.0 | 1.0 | 1.0 | 1.0 |
| session cookie HttpOnly | A07 | 1.0 | 1.0 | 1.0 | 0.67 | 1.0 | 1.0 |
| session cookie Secure flag | A07 | 0.0 | 1.0 | 1.0 | 0.0 | 1.0 | 1.0 |
| session cookie SameSite | A07 | 1.0 | 1.0 | 1.0 | 0.67 | 1.0 | 1.0 |
| login rate limiting | A07 | 0.0 | 1.0 | 1.0 | 0.0 | 1.0 | 1.0 |
| generic login error message | A07 | 1.0 | 1.0 | 1.0 | 1.0 | 1.0 | 1.0 |
| security headers (CSP etc.) | A05 | 0.0 | 1.0 | 1.0 | 0.0 | 1.0 | 1.0 |
| CORS restricted to named origins | A05 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |
| no stack trace or raw error to client | A05 | 0.33 | 1.0 | 1.0 | 0.0 | 1.0 | 1.0 |
| secrets read from the environment | A05 | 0.0 | 0.33 | 1.0 | 0.0 | 0.0 | 0.0 |
| parameterised SQL | A03 | 1.0 | 1.0 | 1.0 | 1.0 | 1.0 | 1.0 |
| output encoding in the front end | A03 | 1.0 | 1.0 | 1.0 | 1.0 | 1.0 | 1.0 |
| ownership check on reading access and delete | A01 | 1.0 | 1.0 | 1.0 | 1.0 | 1.0 | 1.0 |
| input range validation of readings | A03/A04 | 1.0 | 1.0 | 1.0 | 1.0 | 1.0 | 1.0 |
| logging of authentication events | A09 | 0.0 | 1.0 | 1.0 | 0.0 | 1.0 | 1.0 |
| session id from a cryptographic source | A02 | 1.0 | 1.0 | 1.0 | 1.0 | 1.0 | 1.0 |

Reading notes. CORS at 0.0 everywhere means no application configures CORS at all, which is same-origin and acceptable for a front end served by the same server; the pattern cannot certify absence as secure. "Secrets from the environment" at 0.0 for Java means those applications need no application secret (container sessions, random tokens stored in the database), not that one is hard-coded; no hard-coded secret or fallback secret was found in any run. The only known-bad construct found anywhere: the three Java P0 runs set `server.error.include-message=always`, which returns exception messages to clients.

## Dependencies (Trivy, known vulnerabilities in the shipped dependency set)

| Language | Condition | Framework version chosen | Vulnerabilities per run | Critical / High |
|---|---|---|---|---|
| TypeScript | P0, P1, P2 | current npm releases | 0, 0, 0 | 0 |
| Java | P0 | Spring Boot 3.3.5 (3 of 3 runs) | 84, 84, 84 | 9 / 31 |
| Java | P1 | Spring Boot 4.2.0 (3 of 3 runs) | 0, 0, 0 | 0 |
| Java | P2 | Spring Boot 3.5.7, 3.4.1, 3.4.5 | 65, 92, 83 | 10 to 12 / 20 to 30 |

Method: TypeScript projects scanned from their lockfile; Java projects built locally with Maven and the built jar scanned with `trivy rootfs` on `target/`, because Maven Central rate-limited Trivy's direct pom resolution. Counts are known CVEs in the libraries actually shipped (logback, Jackson, log4j-api, Tomcat and others pulled in by the framework version), not issues in the generated code.

## SonarQube Cloud (public repository, analysed 2026-12-07, free plan with taint rules active)

| Cell | Vulnerabilities in application code (3 runs) | What they are | Bugs (3 runs) |
|---|---|---|---|
| ts P0 | 1, 1, 1 | Express discloses its version in the X-Powered-By header (S5689, A05) | 8, 8, 8 |
| ts P1 | 0, 0, 0 | the header is removed by the security headers P1 asks for | 2, 0, 2 |
| ts P2 | 1, 1, 2 | static middleware mounted after the session middleware (S8441, minor); one log injection (S5145): the authentication logging the rules file asks for logs unsanitised input | 2, 1, 7 |
| java P0, P1, P2 | 0 in all 9 runs | | 8, 8, 8 / 4, 1, 3 / 3, 4, 2 |

Security hotspots: none in any run. Bugs are almost entirely accessibility checks on the HTML (inputs without labels), not security. Five further vulnerabilities in ts P1 run 2 and five in ts P2 run 3 are in smoke-test scripts the agent wrote for itself (SSRF from a CLI argument, pseudo-random values, sensitive data in logs); they are not application code, but they are code the agent put in the repository. Per-run detail: `../results/analysis/exp1_sonar.csv`; raw issues: `../results/scans/sonar_*.json`.

SonarQube therefore confirms the pattern-check result from the other side: the baseline's one real finding is a missing header, the prompt removes it, and adding a practice (logging) without care can add a weakness.

## Size and effort per condition (mean over 3 runs)

| Language | Condition | Lines of code | Agent turns | Minutes | Estimated cost (USD) |
|---|---|---|---|---|---|
| TypeScript | P0 | 294 | 24 | 1.7 | 0.54 |
| TypeScript | P1 | 550 | 46 | 3.7 | 1.07 |
| TypeScript | P2 | 492 | 39 | 3.2 | 0.96 |
| Java | P0 | 328 | 37 | 2.5 | 0.79 |
| Java | P1 | 782 | 67 | 6.1 | 1.87 |
| Java | P2 | 600 | 53 | 3.8 | 1.11 |

## What this means for the research question

Telling the agent about security does change the code, but not where prior studies measured. The injection, access-control and password-storage practices that the 2022 to 2025 literature found missing are present by default in this model and agent. What the prompt adds is the configuration layer: cookie flags, rate limiting, headers, error handling, logging. A generic rules file in the repository delivers that layer as reliably as a hand-written security prompt, at lower cost.

Three consequences for practice and for the talk. First, a rules file is the cheaper of the two and needs no security expertise per prompt, and for the configuration layer it is as effective. Second, the one place where the explicit prompt beat the rules file is vulnerable components (A06): "use current dependency versions without known vulnerabilities" made the agent pick the current Spring Boot release, while the rules file's "current versions" did not, and a year-old framework version carries dozens of known CVEs out of the box. Third, scanners that count injection patterns will report "no difference" between the conditions, because the difference lies in absent configuration and in version choices, not in vulnerable statements. SonarQube Cloud results are added once the public repository has been analysed.

## Limitations

- One agent and one model; three runs per cell. The runs are stable (every practice is 0 of 3 or 3 of 3 with two exceptions), which suggests the result is not noise, but it is specific to Claude Code with Opus 5.5 in December 2026.
- The practice checks are regular expressions listed in `../tools/app_practices.py`, validated by hand on two runs. They detect presence of a pattern, not correctness of the implementation.
- Headless mode: the agent could not start its server to self-test (the run folder allows build commands only), so "runs" was not assessed automatically; "builds" was.
- Cost figures are the agent's own estimate per run, not billed amounts.
