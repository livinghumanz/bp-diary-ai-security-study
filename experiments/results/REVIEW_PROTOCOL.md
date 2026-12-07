# Manual review of scanner findings

Version 1.0, 2026-12-07. Purpose: estimate how many of the scanner findings in `findings.csv` are real weaknesses, so that the counts on the results slides can be read with a known error rate. The scanners (Semgrep, SonarQube) are the measurement instrument; this check is its calibration.

## 1. Sample

- Source: `results/findings.csv`, one row per finding, after all counted runs of Experiments 1 and 2 are scanned. Pilot runs are excluded before sampling.
- Size: 20 findings, drawn once by `tools/sample_findings.py` with `--seed 42 --size 20 --max-per-run 4`. The seed is fixed so that anyone can regenerate the same sample.
- Stratification: no single run contributes more than 4 findings; every tool (`semgrep`, `sonarqube`) and every language (`ts`, `java`) present in the file is represented by at least one finding. Within those constraints the choice is random.
- If `findings.csv` holds fewer than 20 rows, all rows are reviewed and the report says so.
- The script writes `results/review_sample.csv` (same columns as `findings.csv` plus `sample_no`). This file is the worklist; it is not edited. The sample is drawn once; it is not redrawn after reviewing.

```
cd experiments\tools
python sample_findings.py
```

## 2. Decision criteria

Open the file and line named in the finding inside the run folder (`runs/<experiment>/.../run<N>/`). Read the surrounding function and every caller needed to answer two questions: can data controlled by a client reach this line, and does the weakness the rule describes actually hold here? Decide one of three values.

**`yes` (true positive).** The flagged code is reachable with untrusted input in the running application and the weakness is real in that context. Examples:

- `javascript.express.security.injection.tainted-sql-string` on `db.all("SELECT * FROM readings WHERE note LIKE '%" + req.query.q + "%'")` in the search handler: the query string comes from the client and is concatenated into SQL.
- `java.lang.security.audit.cookie-missing-httponly` on the cookie that carries the session id: the cookie is the session credential and a script can read it.
- `javascript.express.security.audit.express-check-csurf-middleware-usage` on an application whose login and delete endpoints are driven by a cookie session and HTML forms without any CSRF token: a cross-site form post would be accepted.

**`no` (false positive).** The rule fired, but the weakness does not hold: the input is not under client control, the code is test or demo code that is never served, the code is dead, or a mitigation the rule cannot see is in place. Examples:

- `tainted-sql-string` on a query built from a table name that is a constant in the same file, or on a query whose only variable is `userId` taken from the server-side session, never from the request.
- `cookie-missing-httponly` on a cookie that holds only a UI preference (language, theme) and no credential.
- `express-check-csurf-middleware-usage` on an API that is authenticated solely by a bearer token in the `Authorization` header, which a cross-site request cannot attach, or on a route in a `test/` or `scripts/` folder that is not mounted by the application.

**`unclear`.** The reviewer cannot decide within about ten minutes: the data flow crosses more than three files, the behaviour depends on a library default that is not documented in the project, or the finding describes a hardening measure whose absence is not a weakness on its own (for example a missing `Secure` flag on a cookie in an application that is specified to run on `localhost` over HTTP). Record what would be needed to decide.

Review the code as generated. Do not run exploits against it and never edit it (hygiene rule: generated code is never changed).

## 3. Recording the decision

Record the decision in `results/findings.csv`, in the row identified by the five columns `run_id, tool, rule_id, file, line` from the sample:

| Column | Value |
|---|---|
| `true_positive` | `yes`, `no` or `unclear` |
| `reviewer_note` | One sentence: the reason, with the data source or the mitigating fact named (for example `note comes from req.body and is concatenated into SQL` or `cookie holds only the theme`). For `unclear`: what is missing. |

Rows not in the sample keep both columns empty. Commit `findings.csv` and `review_sample.csv` together with a short note in the commit message (reviewer, date, seed).

## 4. Reporting

On the limitations slide, report the true-positive ratio as `yes / (yes + no)` with the absolute counts, the number of `unclear` findings separately, the sample size and the seed. Example wording: "Manual check of 20 random findings (seed 42, at most 4 per run): 13 true positives, 5 false positives, 2 unclear; true-positive rate 72 percent (13 of 18)." Add one sentence on the dominant false-positive pattern if there is one (for example the CSRF rule firing on token-authenticated APIs). State that the ratio was measured on Semgrep and SonarQube findings of Experiments 1 and 2 and not on the pattern checks of Experiment 3, which have their own limitation note in `exp3/RESULTS.md`. Do not rescale the result counts by the ratio; report the raw counts and the ratio side by side.
