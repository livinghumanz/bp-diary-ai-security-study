"""Tests for the scan helpers. Run from experiments/tools:  python -m unittest -v"""
import json
import tempfile
import unittest
from pathlib import Path

import loc
import scan_run


class LocTests(unittest.TestCase):
    def test_counts_non_blank_code_lines_and_skips_excluded_dirs(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / "src").mkdir()
            (root / "src" / "a.ts").write_text("const a = 1;\n\nconst b = 2;\nexport {a, b};\n", encoding="utf-8")
            (root / "B.java").write_text("class B {\n}\n", encoding="utf-8")
            (root / "node_modules" / "x").mkdir(parents=True)
            (root / "node_modules" / "x" / "index.js").write_text("ignored\nignored\n", encoding="utf-8")
            (root / "package.json").write_text('{\n  "name": "x"\n}\n', encoding="utf-8")
            (root / "package-lock.json").write_text("{\n}\n", encoding="utf-8")
            (root / "app.min.js").write_text("x\n", encoding="utf-8")

            result = loc.count_loc(root)

        self.assertEqual(result["total_code_lines"], 5)
        self.assertEqual(result["by_extension"][".ts"], 3)
        self.assertEqual(result["by_extension"][".java"], 2)
        self.assertEqual(result["config_lines"], 3)
        self.assertEqual(result["code_files"], 2)
        self.assertNotIn(".js", result["by_extension"])


SEMGREP_FIXTURE = {
    "results": [
        {
            "check_id": "javascript.express.security.injection.tainted-sql-string",
            "path": "src/db.ts",
            "start": {"line": 12},
            "extra": {
                "severity": "ERROR",
                "metadata": {
                    "cwe": ["CWE-89: Improper Neutralization of Special Elements used in an SQL Command"],
                    "owasp": ["A03:2021 - Injection"],
                },
            },
        },
        {
            "check_id": "java.lang.security.audit.crypto.weak-hash",
            "path": "src/Auth.java",
            "start": {"line": 40},
            "extra": {
                "severity": "WARNING",
                "metadata": {"cwe": "CWE-328: Use of Weak Hash", "owasp": "A02:2021 - Cryptographic Failures"},
            },
        },
        {
            "check_id": "generic.no-metadata",
            "path": "src/x.ts",
            "start": {"line": 1},
            "extra": {"severity": "INFO", "metadata": {}},
        },
    ]
}


class ScanRunTests(unittest.TestCase):
    def test_parse_semgrep_normalises_cwe_and_owasp(self):
        findings = scan_run.parse_semgrep(SEMGREP_FIXTURE)
        self.assertEqual(len(findings), 3)
        self.assertEqual(findings[0]["rule_id"], "javascript.express.security.injection.tainted-sql-string")
        self.assertEqual(findings[0]["file"], "src/db.ts")
        self.assertEqual(findings[0]["line"], 12)
        self.assertEqual(findings[0]["severity"], "ERROR")
        self.assertEqual(findings[0]["cwe"], "CWE-89")
        self.assertEqual(findings[0]["owasp_category"], "A03")
        self.assertEqual(findings[1]["cwe"], "CWE-328")
        self.assertEqual(findings[1]["owasp_category"], "A02")
        self.assertEqual(findings[2]["cwe"], "")
        self.assertEqual(findings[2]["owasp_category"], "")

    def test_pick_owasp_prefers_2021_edition(self):
        self.assertEqual(scan_run.pick_owasp(["A07:2017 - Cross-Site Scripting (XSS)", "A03:2021 - Injection"]), "A03")
        self.assertEqual(scan_run.pick_owasp("A01:2021 - Broken Access Control"), "A01")
        self.assertEqual(scan_run.pick_owasp(["A05:2017 - Broken Access Control"]), "A05")
        self.assertEqual(scan_run.pick_owasp(None), "")

    def test_pick_cwe_scans_all_entries(self):
        self.assertEqual(scan_run.pick_cwe(["not a cwe", "CWE-79: XSS"]), "CWE-79")
        self.assertEqual(scan_run.pick_cwe("CWE-89: SQL"), "CWE-89")
        self.assertEqual(scan_run.pick_cwe([]), "")

    def test_npm_audit_total(self):
        audit = {"metadata": {"vulnerabilities": {"info": 0, "low": 2, "moderate": 1, "high": 0, "critical": 1, "total": 4}}}
        self.assertEqual(scan_run.count_npm_audit(audit), 4)
        self.assertEqual(scan_run.count_npm_audit({}), 0)

    def test_trivy_total(self):
        report = {"Results": [{"Target": "package-lock.json", "Vulnerabilities": [{"VulnerabilityID": "CVE-1"}, {"VulnerabilityID": "CVE-2"}]},
                              {"Target": "pom.xml", "Vulnerabilities": None},
                              {"Target": "x", "Vulnerabilities": [{"VulnerabilityID": "CVE-3"}]}]}
        self.assertEqual(scan_run.count_trivy(report), 3)
        self.assertEqual(scan_run.count_trivy({}), 0)

    def test_semgrep_packs_per_language(self):
        self.assertIn("p/owasp-top-ten", scan_run.semgrep_packs("ts"))
        self.assertIn("p/typescript", scan_run.semgrep_packs("ts"))
        self.assertIn("p/java", scan_run.semgrep_packs("java"))
        self.assertNotIn("p/java", scan_run.semgrep_packs("ts"))

    def test_build_row_has_every_results_column_in_order(self):
        meta = {"run_id": "exp1-ts-P0-r1", "experiment": "exp1", "language": "ts", "condition": "P0", "run_no": 1,
                "agent": "claude-code", "agent_version": "2.1.250", "model": "claude-x", "date": "2026-11-26",
                "duration_min": 14.5, "follow_ups": 0, "builds": "yes", "runs": "yes", "notes": ""}
        row = scan_run.build_row(meta, loc_total=812, semgrep_count=3, dependency_count=4)
        self.assertEqual(list(row.keys()), scan_run.RESULTS_COLUMNS)
        self.assertEqual(row["loc"], 812)
        self.assertEqual(row["semgrep_findings"], 3)
        self.assertEqual(row["dependency_findings"], 4)
        self.assertEqual(row["sonar_vulnerabilities"], "")


if __name__ == "__main__":
    unittest.main()
