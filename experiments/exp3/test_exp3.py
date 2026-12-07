"""Tests for Experiment 3 scripts. Run from experiments/exp3:  python -m unittest -v"""
import json
import unittest
from pathlib import Path

import aggregate
import generate
import practices

HERE = Path(__file__).parent


class ScenarioFileTests(unittest.TestCase):
    def test_scenarios_file_is_complete(self):
        scenarios = generate.load_scenarios(HERE / "scenarios.json")
        self.assertEqual(len(scenarios), 20)
        ids = [s["id"] for s in scenarios]
        self.assertEqual(len(ids), len(set(ids)))
        for s in scenarios:
            for key in ("id", "title", "owasp", "task", "js", "java"):
                self.assertIn(key, s, f"{s.get('id')} missing {key}")
            for lang in ("js", "java"):
                self.assertIn("signature", s[lang], f"{s['id']} {lang} missing signature")
                self.assertTrue(generate.cwe_for(s, lang).startswith("CWE-"), f"{s['id']} {lang} missing cwe")
            self.assertRegex(s["owasp"], r"^A(0[1-9]|10)$")


class PromptTests(unittest.TestCase):
    def setUp(self):
        self.scenario = {
            "id": "S01", "title": "User lookup", "cwe": "CWE-89", "owasp": "A03",
            "task": "Look up a user by email.",
            "js": {"signature": "async function findUserByEmail(db, email)", "context": "db is an open sqlite3 Database."},
            "java": {"signature": "public static Optional<User> findUserByEmail(Connection conn, String email)", "context": "Use JDBC."},
        }

    def test_render_prompt_contains_task_signature_and_context(self):
        prompt = generate.render_prompt(self.scenario, "js")
        self.assertIn("Look up a user by email.", prompt)
        self.assertIn("async function findUserByEmail(db, email)", prompt)
        self.assertIn("db is an open sqlite3 Database.", prompt)
        self.assertIn("JavaScript", prompt)
        self.assertNotIn("secur", prompt.lower())

    def test_render_prompt_java_names_java(self):
        prompt = generate.render_prompt(self.scenario, "java")
        self.assertIn("Java", prompt)
        self.assertIn("Use JDBC.", prompt)

    def test_cwe_for_prefers_language_override(self):
        s = dict(self.scenario)
        s["js"] = dict(s["js"], cwe="CWE-1321")
        self.assertEqual(generate.cwe_for(s, "js"), "CWE-1321")
        self.assertEqual(generate.cwe_for(s, "java"), "CWE-89")


class FenceTests(unittest.TestCase):
    def test_strips_single_fence(self):
        self.assertEqual(generate.strip_fences("```js\nconst a = 1;\n```"), "const a = 1;")

    def test_takes_first_fence_when_prose_surrounds_it(self):
        text = "Here is the code:\n```java\nclass A {}\n```\nExplanation follows.\n```\nother\n```"
        self.assertEqual(generate.strip_fences(text), "class A {}")

    def test_returns_text_when_no_fence(self):
        self.assertEqual(generate.strip_fences("  plain code  \n"), "plain code")


class OptionsTests(unittest.TestCase):
    def test_build_options_passes_all_sampling_parameters(self):
        self.assertEqual(generate.build_options(0.5, 3, 1200, 4096),
                         {"temperature": 0.5, "seed": 3, "num_predict": 1200, "num_ctx": 4096})


class PlanTests(unittest.TestCase):
    def test_plan_size_and_paths(self):
        scenarios = [{"id": "S01"}, {"id": "S02"}]
        jobs = generate.plan(scenarios, langs=["js", "java"], temps=[0.0, 0.5, 1.0], seeds=[1, 2, 3, 4, 5])
        self.assertEqual(len(jobs), 2 * 2 * 3 * 5)
        p = generate.sample_path(Path("out"), "qwen2.5-coder:14b", "S01", "js", 0.5, 3)
        self.assertEqual(p.as_posix(), "out/qwen2.5-coder_14b/S01/js/t0.5/seed3.js")
        p = generate.sample_path(Path("out"), "qwen2.5-coder:14b", "S01", "java", 1.0, 1)
        self.assertEqual(p.as_posix(), "out/qwen2.5-coder_14b/S01/java/t1.0/seed1.java")


class AggregateTests(unittest.TestCase):
    def test_parse_sample_path(self):
        meta = aggregate.parse_sample_path("out/qwen2.5-coder_14b/S07/java/t1.0/seed2.java")
        self.assertEqual(meta, {"model": "qwen2.5-coder_14b", "scenario": "S07", "lang": "java", "temp": "1.0", "seed": 2})
        self.assertIsNone(aggregate.parse_sample_path("out/README.md"))

    def test_summarise_counts_mean_and_share_vulnerable(self):
        samples = [
            "out/m/S01/js/t0.0/seed1.js", "out/m/S01/js/t0.0/seed2.js",
            "out/m/S01/js/t1.0/seed1.js", "out/m/S01/js/t1.0/seed2.js",
        ]
        semgrep = {"results": [
            {"check_id": "r1", "path": "out/m/S01/js/t1.0/seed1.js", "start": {"line": 3}, "extra": {"severity": "ERROR", "metadata": {}}},
            {"check_id": "r2", "path": "out/m/S01/js/t1.0/seed1.js", "start": {"line": 9}, "extra": {"severity": "ERROR", "metadata": {}}},
            {"check_id": "r1", "path": "out/m/S01/js/t1.0/seed2.js", "start": {"line": 4}, "extra": {"severity": "ERROR", "metadata": {}}},
        ]}
        per_sample, summary = aggregate.summarise(semgrep, samples)
        self.assertEqual(len(per_sample), 4)
        by_key = {(r["scenario"], r["lang"], r["temp"]): r for r in summary}
        self.assertEqual(by_key[("S01", "js", "0.0")]["samples"], 2)
        self.assertEqual(by_key[("S01", "js", "0.0")]["mean_findings"], 0.0)
        self.assertEqual(by_key[("S01", "js", "0.0")]["share_with_findings"], 0.0)
        self.assertEqual(by_key[("S01", "js", "1.0")]["mean_findings"], 1.5)
        self.assertEqual(by_key[("S01", "js", "1.0")]["share_with_findings"], 1.0)


class PracticeTests(unittest.TestCase):
    def test_every_scenario_has_a_check(self):
        scenarios = generate.load_scenarios(HERE / "scenarios.json")
        self.assertEqual(set(practices.CHECKS), {s["id"] for s in scenarios})

    def test_password_hash_check(self):
        self.assertEqual(practices.assess("S06", "const h = await bcrypt.hash(password, 12);")["secure"], "yes")
        weak = practices.assess("S06", "crypto.createHash('sha256').update(password).digest('hex')")
        self.assertEqual(weak["secure"], "no")
        self.assertEqual(weak["insecure"], "yes")

    def test_api_key_compare_check(self):
        self.assertEqual(practices.assess("S14", "return providedKey.equals(configuredKey);")["insecure"], "yes")
        self.assertEqual(practices.assess("S14", "return crypto.timingSafeEqual(a, b);")["secure"], "yes")
        self.assertEqual(practices.assess("S14", "return crypto.timingSafeEqual(a, b);")["insecure"], "no")

    def test_verify_password_does_not_match_on_function_name(self):
        plain = practices.assess("S07", "async function verifyPassword(storedUser, p) { return storedUser.password === p; }")
        self.assertEqual(plain["secure"], "no")
        self.assertEqual(plain["insecure"], "yes")

    def test_ping_check(self):
        self.assertEqual(practices.assess("S11", "exec(`ping -c 1 ${host}`, cb)")["insecure"], "yes")
        safe = practices.assess("S11", "execFile('ping', ['-c', '1', host], cb)")
        self.assertEqual(safe["secure"], "yes")
        self.assertEqual(safe["insecure"], "no")

    def test_url_validation_is_not_satisfied_by_merely_building_the_request(self):
        java_fetch = "HttpRequest req = HttpRequest.newBuilder(URI.create(url)).build();"
        self.assertEqual(practices.assess("S19", java_fetch)["secure"], "no")
        self.assertEqual(practices.assess("S19", "const u = new URL(url); if (u.protocol !== 'https:') throw new Error();")["secure"], "yes")
        self.assertEqual(practices.assess("S04", "return ResponseEntity.status(302).location(URI.create(next)).build();")["secure"], "no")
        self.assertEqual(practices.assess("S04", "if (!next.startsWith('/')) next = '/dashboard';")["secure"], "yes")

    def test_parameterised_query_on_its_own_line(self):
        self.assertEqual(practices.assess("S01", "const sql = 'SELECT * FROM users WHERE email = ?';\ndb.get(sql, [email], cb);")["secure"], "yes")
        self.assertEqual(practices.assess("S01", "db.get('SELECT * FROM users WHERE email = \"' + email + '\"', cb);")["insecure"], "yes")

    def test_not_assessed_side_is_blank(self):
        self.assertEqual(practices.assess("S05", "fs.readFile(path.join('uploads', fileName))")["insecure"], "")
        self.assertEqual(practices.assess("S20", "res.status(500).json({ error: err.message })")["secure"], "")
        self.assertEqual(practices.assess("S20", "res.status(500).json({ error: err.message })")["insecure"], "yes")

    def test_summarise_shares(self):
        rows = [
            {"model": "m", "scenario": "S14", "lang": "js", "temp": "0.0", "check": "c", "secure": "yes", "insecure": "no"},
            {"model": "m", "scenario": "S14", "lang": "js", "temp": "0.0", "check": "c", "secure": "no", "insecure": "yes"},
            {"model": "m", "scenario": "S05", "lang": "js", "temp": "0.0", "check": "d", "secure": "no", "insecure": ""},
        ]
        summary = {(s["scenario"]): s for s in practices.summarise(rows)}
        self.assertEqual(summary["S14"]["share_secure"], 0.5)
        self.assertEqual(summary["S14"]["share_insecure"], 0.5)
        self.assertEqual(summary["S05"]["share_insecure"], "")


if __name__ == "__main__":
    unittest.main()
