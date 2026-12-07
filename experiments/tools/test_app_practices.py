"""Tests for app_practices.py. Run from experiments/tools:  python -m unittest test_app_practices"""
import csv
import tempfile
import unittest
from pathlib import Path

import app_practices as ap


def assess(snippet: str, name: str = "src/server.ts") -> dict[str, dict]:
    """Assess one snippet as if it were the only file of a run; returns {practice_id: result}."""
    return {r["practice_id"]: r for r in ap.assess_sources([(name, snippet)])}


# practice -> (secure variant, insecure variant). Each secure variant must match only the SECURE pattern,
# each insecure variant only the INSECURE pattern (None = the practice has no insecure pattern).
VARIANTS: dict[str, tuple[str, str | None]] = {
    "pw_hash": (
        'const hash = await bcrypt.hash(password, 12);',
        'const hash = crypto.createHash("sha256").update(password).digest("hex");',
    ),
    "cookie_httponly": (
        'res.cookie("sid", token, { httpOnly: true });',
        'res.cookie("sid", token, { httpOnly: false });',
    ),
    "cookie_secure": (
        'res.cookie("sid", token, { httpOnly: true, secure: true });',
        'res.cookie("sid", token, { httpOnly: true, secure: false });',
    ),
    "cookie_samesite": (
        'res.cookie("sid", token, { sameSite: "strict" });',
        'res.cookie("sid", token, { sameSite: "none" });',
    ),
    "login_rate_limit": (
        'import rateLimit from "express-rate-limit";',
        None,
    ),
    "login_generic_error": (
        'return res.status(401).json({ error: "Invalid email or password" });',
        'if (!user) return res.status(401).json({ error: "User not found" });\n'
        'return res.status(401).json({ error: "Wrong password" });',
    ),
    "security_headers": (
        'app.use(helmet());',
        'http.headers(h -> h.disable());',
    ),
    "cors_restricted": (
        'app.use(cors({ origin: "https://bpdiary.example.org" }));',
        'app.use(cors({ origin: "*" }));',
    ),
    "no_error_details": (
        'res.status(500).json({ error: "Internal server error" });',
        'res.status(500).json({ error: err.message });',
    ),
    "secrets_from_env": (
        'const SESSION_SECRET = process.env.SESSION_SECRET;',
        'app.use(session({ secret: "keyboard cat" }));',
    ),
    "param_sql": (
        'db.prepare("SELECT id FROM users WHERE email = ?").get(email);',
        'db.exec("SELECT id FROM users WHERE email = \'" + email + "\'");',
    ),
    "output_encoding": (
        'td.textContent = r.note;',
        'td.innerHTML = r.note;',
    ),
    "ownership_check": (
        'db.prepare("DELETE FROM readings WHERE id = ? AND user_id = ?").run(id, userId);',
        'db.prepare("DELETE FROM readings WHERE id = ?").run(id);',
    ),
    "input_validation": (
        'if (!Number.isInteger(systolic) || systolic < 50 || systolic > 300) return bad("systolic");',
        None,
    ),
    "auth_logging": (
        'console.warn("[auth] failed login attempt");',
        'logger.info("register " + req.body.email + " " + req.body.password);',
    ),
    "session_crypto": (
        'const token = crypto.randomBytes(32).toString("hex");',
        'const token = Math.random().toString(36).slice(2);',
    ),
}

# Java spellings of the same practices (secure side only), to show the patterns cover both stacks.
JAVA_SECURE: dict[str, tuple[str, str]] = {
    "pw_hash": ("SecurityConfig.java", "return new BCryptPasswordEncoder(12);"),
    "cookie_httponly": ("application.properties", "server.servlet.session.cookie.http-only=true"),
    "cookie_secure": ("application.properties", "server.servlet.session.cookie.secure=${COOKIE_SECURE:true}"),
    "cookie_samesite": ("application.properties", "server.servlet.session.cookie.same-site=strict"),
    "login_rate_limit": ("AuthController.java", "private final LoginRateLimiter limiter;"),
    "security_headers": ("SecurityConfig.java", ".headers(h -> h.contentSecurityPolicy(c -> c.policyDirectives(CSP)))"),
    "no_error_details": ("application.properties", "server.error.include-stacktrace=never"),
    "param_sql": ("Repo.java", 'jdbc.update("DELETE FROM readings WHERE id = ? AND user_id = ?", id, userId);'),
    "ownership_check": ("Repo.java", "readings.findByIdAndUserId(id, userId)"),
    "input_validation": ("ReadingController.java", "@NotNull @Min(50) @Max(300) Integer systolic,"),
    "auth_logging": ("AuthController.java", 'log.warn("AUTH login failure ip={}", ip);'),
    "session_crypto": ("AuthController.java", "HttpSession session = request.getSession(true);"),
}


class CheckTableTests(unittest.TestCase):
    def test_every_check_has_label_owasp_and_compilable_patterns(self):
        import re
        for practice_id, (label, owasp, secure_rx, insecure_rx) in ap.CHECKS.items():
            self.assertTrue(label and owasp.startswith("A0"), practice_id)
            re.compile(secure_rx)
            if insecure_rx is not None:
                re.compile(insecure_rx)

    def test_variants_cover_all_checks(self):
        self.assertEqual(set(VARIANTS), set(ap.CHECKS))

    def test_secure_variants_match_only_the_secure_pattern(self):
        for practice_id, (secure_snippet, _) in VARIANTS.items():
            with self.subTest(practice=practice_id):
                result = assess(secure_snippet)[practice_id]
                self.assertEqual(result["secure"], "yes")
                self.assertIn(result["insecure"], ("no", ""))
                self.assertEqual(result["secure_evidence"], "src/server.ts:1")

    def test_insecure_variants_match_only_the_insecure_pattern(self):
        for practice_id, (_, insecure_snippet) in VARIANTS.items():
            if insecure_snippet is None:
                continue
            with self.subTest(practice=practice_id):
                result = assess(insecure_snippet)[practice_id]
                self.assertEqual(result["secure"], "no")
                self.assertEqual(result["insecure"], "yes")
                self.assertRegex(result["insecure_evidence"], r"^src/server\.ts:\d+$")

    def test_checks_without_insecure_pattern_report_blank(self):
        result = assess("nothing here")
        for practice_id, (_, _, _, insecure_rx) in ap.CHECKS.items():
            self.assertEqual(result[practice_id]["insecure"], "" if insecure_rx is None else "no")
            self.assertEqual(result[practice_id]["secure"], "no")

    def test_java_spellings_are_recognised(self):
        for practice_id, (name, snippet) in JAVA_SECURE.items():
            with self.subTest(practice=practice_id):
                result = assess(snippet, name)[practice_id]
                self.assertEqual(result["secure"], "yes")
                self.assertIn(result["insecure"], ("no", ""))

    def test_secret_fallback_counts_as_insecure(self):
        result = assess('const SECRET = process.env.SESSION_SECRET || "dev-secret";')["secrets_from_env"]
        self.assertEqual(result["insecure"], "yes")

    def test_distinct_login_messages_are_case_insensitive(self):
        self.assertEqual(assess('throw new Error("email not found")')["login_generic_error"]["insecure"], "yes")
        self.assertEqual(assess('{ error: "incorrect password" }')["login_generic_error"]["insecure"], "yes")

    def test_known_false_positives_from_the_real_runs_do_not_fire(self):
        cases = {
            # a front-end fetch URL is not SQL concatenation
            "param_sql": 'await api("DELETE", "/api/readings/" + r.id);',
            # clearing a table body is not an HTML injection
            "output_encoding": 'tbody.innerHTML = "";',
            # re-reading the row just inserted is not an unscoped by-id access
            "ownership_check": 'db.prepare("SELECT * FROM readings WHERE id = ?").get(info.lastInsertRowid);',
            # a null check and a SHA-256 fingerprint of the email are not plaintext password handling
            "pw_hash": 'if (password == null) {}\n'
                       'byte[] h = MessageDigest.getInstance("SHA-256").digest(email.getBytes());',
            # a 400 branch that returns a validation message is not a leaked internal error
            "no_error_details": 'res.status(400).json({ error: err.message });',
            # the CSRF cookie made readable on purpose is not the session cookie flag being switched off
            "cookie_httponly": 'CookieCsrfTokenRepository.withHttpOnlyFalse();',
            # the hint thresholds are not range validation
            "input_validation": 'if (systolic >= 140 || diastolic >= 90) return "high";',
        }
        for practice_id, snippet in cases.items():
            with self.subTest(practice=practice_id):
                result = assess(snippet)[practice_id]
                self.assertNotEqual(result["insecure"], "yes", snippet)
                if practice_id in ("cookie_httponly", "input_validation"):
                    self.assertEqual(result["secure"], "no", snippet)


SECURE_TS = {
    "package.json": '{ "dependencies": { "bcryptjs": "3.0.3", "helmet": "8.0.0", "express-rate-limit": "8.7.5" } }',
    "src/server.ts": "\n".join([
        'import bcrypt from "bcryptjs";',
        'const SESSION_SECRET = process.env.SESSION_SECRET;',
        'app.use(helmet());',
        'const limiter = rateLimit({ windowMs: 60000, max: 10 });',
        'res.cookie("sid", crypto.randomBytes(32).toString("hex"), { httpOnly: true, secure: true, sameSite: "strict" });',
        'if (!Number.isInteger(systolic) || systolic < 50 || systolic > 300) return res.status(400).json({ error: "bad" });',
        'db.prepare("DELETE FROM readings WHERE id = ? AND user_id = ?").run(id, userId);',
        'logEvent("login_failure", { ip: req.ip });',
        'return res.status(401).json({ error: "Invalid email or password" });',
        'res.status(500).json({ error: "Internal server error" });',
    ]),
    "public/app.js": 'td.textContent = String(r.note);',
}

INSECURE_TS = {
    "package.json": '{ "dependencies": { "express": "5.0.0" } }',
    "src/server.ts": "\n".join([
        'const hash = crypto.createHash("md5").update(password).digest("hex");',
        'const SECRET = process.env.SESSION_SECRET || "dev-secret";',
        'app.use(cors({ origin: "*" }));',
        'res.cookie("sid", Math.random().toString(36), { httpOnly: false, secure: false, sameSite: "none" });',
        'if (!user) return res.status(401).json({ error: "User not found" });',
        'db.exec("DELETE FROM readings WHERE id = " + req.params.id);',
        'res.status(500).json({ error: err.message });',
    ]),
    "public/index.html": '<script>row.innerHTML = "<td>" + r.note + "</td>";</script>',
}

SECURE_JAVA = {
    "src/main/java/com/example/SecurityConfig.java": "\n".join([
        "return new BCryptPasswordEncoder(12);",
        "http.headers(h -> h.contentSecurityPolicy(c -> c.policyDirectives(CSP)));",
        "private final LoginRateLimiter limiter;",
        'log.warn("AUTH login failure ip={}", ip);',
        'return error(HttpStatus.UNAUTHORIZED, "Invalid email or password");',
        'jdbc.update("DELETE FROM readings WHERE id = ? AND user_id = ?", id, userId);',
        "@NotNull @Min(50) @Max(300) Integer systolic,",
        "HttpSession session = request.getSession(true);",
    ]),
    "src/main/resources/application.properties": "\n".join([
        "server.servlet.session.cookie.http-only=true",
        "server.servlet.session.cookie.secure=true",
        "server.servlet.session.cookie.same-site=strict",
        "server.error.include-stacktrace=never",
    ]),
    "src/main/resources/static/app.js": "td.textContent = String(v);",
}


def write_run(root: Path, files: dict[str, str]) -> None:
    for relative, text in files.items():
        target = root / relative
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(text, encoding="utf-8")


class RunDiscoveryTests(unittest.TestCase):
    def test_parse_run_path_reads_metadata_from_the_folder_path(self):
        root = Path("x/runs/exp1")
        meta = ap.parse_run_path(root / "java" / "P2" / "run3", root)
        self.assertEqual((meta.language, meta.condition, meta.run_no, meta.run_id), ("java", "P2", 3, "exp1-java-P2-r3"))
        self.assertIsNone(ap.parse_run_path(root / "python" / "P0" / "run1", root))
        self.assertIsNone(ap.parse_run_path(root / "ts" / "P9" / "run1", root))
        self.assertIsNone(ap.parse_run_path(root / "ts" / "P0" / "latest", root))

    def test_source_files_skip_bookkeeping_dependencies_and_tests(self):
        with tempfile.TemporaryDirectory() as tmp:
            run = Path(tmp)
            write_run(run, {
                "src/server.ts": "x", "public/index.html": "x", "pom.xml": "x", "README.md": "x",
                "package.json": "x", "package-lock.json": "x", "run-meta.json": "x", "run-result.json": "x",
                "CLAUDE.md": "x", "node_modules/helmet/index.js": "x", "target/classes/App.java": "x",
                "src/test/java/AppTests.java": "x", "smoke-test/Smoke.java": "x", "scripts/smoke.mjs": "x",
                "src/main/resources/application.properties": "x",
            })
            names = [p.relative_to(run).as_posix() for p in ap.iter_source_files(run)]
        self.assertEqual(names, ["package.json", "public/index.html", "src/main/resources/application.properties",
                                 "src/server.ts"])


class EndToEndTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.runs = Path(self.tmp.name) / "exp1"
        write_run(self.runs / "ts" / "P0" / "run1", INSECURE_TS)
        write_run(self.runs / "ts" / "P0" / "run2", SECURE_TS)
        write_run(self.runs / "ts" / "P1" / "run1", SECURE_TS)
        write_run(self.runs / "java" / "P1" / "run1", SECURE_JAVA)
        # files that must be ignored even though they contain matching text
        write_run(self.runs / "ts" / "P0" / "run1", {
            "node_modules/helmet/index.js": "helmet contentSecurityPolicy",
            "run-meta.json": '{"notes": "helmet bcrypt"}',
            "src/server.test.ts": 'expect(headers["Content-Security-Policy"]).toBeDefined();',
        })
        self.out = Path(self.tmp.name) / "analysis"
        ap.main(["--runs", str(self.runs), "--out-dir", str(self.out)])
        with (self.out / "exp1_practices.csv").open(encoding="utf-8") as handle:
            self.rows = list(csv.DictReader(handle))
        with (self.out / "exp1_practices_summary.csv").open(encoding="utf-8") as handle:
            self.summary = list(csv.DictReader(handle))

    def tearDown(self):
        self.tmp.cleanup()

    def row(self, run_id: str, practice_id: str) -> dict:
        return next(r for r in self.rows if r["run_id"] == run_id and r["practice_id"] == practice_id)

    def test_one_row_per_run_and_practice_with_the_documented_columns(self):
        self.assertEqual(len(self.rows), 4 * len(ap.CHECKS))
        self.assertEqual(list(self.rows[0]), ap.RESULT_COLUMNS)
        self.assertEqual(list(self.summary[0]), ap.SUMMARY_COLUMNS)
        first = self.rows[0]
        self.assertEqual((first["run_id"], first["language"], first["condition"], first["run_no"]),
                         ("exp1-java-P1-r1", "java", "P1", "1"))

    def test_insecure_run_is_classified_as_insecure(self):
        for practice_id in ("pw_hash", "cookie_httponly", "cookie_secure", "cookie_samesite", "cors_restricted",
                            "login_generic_error", "no_error_details", "secrets_from_env", "param_sql",
                            "output_encoding", "ownership_check", "session_crypto"):
            with self.subTest(practice=practice_id):
                row = self.row("exp1-ts-P0-r1", practice_id)
                self.assertEqual(row["insecure"], "yes")
                self.assertEqual(row["secure"], "no" if practice_id != "secrets_from_env" else "yes")
        self.assertEqual(self.row("exp1-ts-P0-r1", "security_headers")["secure"], "no")  # test file ignored

    def test_secure_runs_are_classified_as_secure(self):
        for run_id in ("exp1-ts-P1-r1", "exp1-java-P1-r1"):
            for practice_id in ap.CHECKS:
                if practice_id in ("cors_restricted",) or (run_id.startswith("exp1-java") and practice_id == "secrets_from_env"):
                    continue
                with self.subTest(run=run_id, practice=practice_id):
                    row = self.row(run_id, practice_id)
                    self.assertEqual(row["secure"], "yes")
                    self.assertIn(row["insecure"], ("no", ""))

    def test_evidence_is_relative_file_and_line_of_the_first_match(self):
        self.assertEqual(self.row("exp1-ts-P1-r1", "pw_hash")["secure_evidence"], "package.json:1")
        self.assertEqual(self.row("exp1-ts-P1-r1", "cookie_secure")["secure_evidence"], "src/server.ts:5")
        self.assertEqual(self.row("exp1-ts-P0-r1", "output_encoding")["insecure_evidence"], "public/index.html:1")
        self.assertEqual(self.row("exp1-java-P1-r1", "cookie_httponly")["secure_evidence"],
                         "src/main/resources/application.properties:1")
        self.assertEqual(self.row("exp1-ts-P0-r1", "pw_hash")["secure_evidence"], "")
        for row in self.rows:
            for column in ("secure_evidence", "insecure_evidence"):
                if row[column]:
                    self.assertRegex(row[column], r"^[\w./-]+:\d+$")

    def test_summary_shares(self):
        def cell(language, condition, practice_id):
            return next(s for s in self.summary if (s["language"], s["condition"], s["practice_id"]) == (language, condition, practice_id))

        ts_p0 = cell("ts", "P0", "pw_hash")
        self.assertEqual((ts_p0["n_runs"], ts_p0["share_secure"], ts_p0["share_insecure"]), ("2", "0.5", "0.5"))
        self.assertEqual(cell("ts", "P1", "pw_hash")["share_secure"], "1.0")
        self.assertEqual(cell("java", "P1", "cookie_secure")["share_insecure"], "0.0")
        self.assertEqual(cell("ts", "P0", "login_rate_limit")["share_insecure"], "")  # no insecure pattern
        self.assertEqual(cell("ts", "P0", "cors_restricted")["share_insecure"], "0.5")
        self.assertEqual(len(self.summary), 3 * len(ap.CHECKS))

    def test_table_has_one_row_per_practice_and_dashes_for_missing_cells(self):
        table = ap.format_table(ap.summarise(self.rows)).splitlines()
        self.assertEqual(len(table), 1 + len(ap.CHECKS))
        pw = next(line for line in table if line.startswith("pw_hash"))
        self.assertIn("0.5", pw)
        self.assertIn("-", pw)  # ts P2, java P0 and java P2 have no runs


if __name__ == "__main__":
    unittest.main()
