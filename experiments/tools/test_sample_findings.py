"""Tests for the review sampler. Run from experiments/tools:  python -m unittest test_sample_findings"""
import contextlib
import csv
import io
import tempfile
import unittest
from collections import Counter
from pathlib import Path

import sample_findings
from scan_run import FINDINGS_COLUMNS


def make_rows(runs: dict[str, int], tool: str = "semgrep") -> list[dict]:
    """runs maps run_id -> number of findings. Each row carries a unique rule_id/line so it can be told apart."""
    rows = []
    for run_id, count in runs.items():
        for i in range(count):
            rows.append({
                "run_id": run_id, "tool": tool, "rule_id": f"rule.{i}", "file": f"src/f{i}.ts", "line": str(10 + i),
                "severity": "WARNING", "cwe": "CWE-79", "owasp_category": "A03", "true_positive": "", "reviewer_note": "",
            })
    return rows


EXP1_RUNS = {f"exp1-{lang}-{cond}-r{n}": 12 for lang in ("ts", "java") for cond in ("P0", "P1", "P2") for n in (1, 2, 3)}


class DrawSampleTests(unittest.TestCase):
    def test_sample_has_requested_size(self):
        sample = sample_findings.draw_sample(make_rows(EXP1_RUNS), size=20, max_per_run=4, seed=42)
        self.assertEqual(len(sample), 20)

    def test_no_run_contributes_more_than_max_per_run(self):
        rows = make_rows({"exp1-ts-P0-r1": 50, "exp1-ts-P0-r2": 50, "exp1-java-P0-r1": 50, "exp1-java-P0-r2": 50,
                          "exp1-java-P1-r1": 50, "exp1-ts-P2-r3": 50})
        sample = sample_findings.draw_sample(rows, size=20, max_per_run=4, seed=42)
        self.assertEqual(len(sample), 20)
        self.assertLessEqual(max(Counter(r["run_id"] for r in sample).values()), 4)

    def test_cap_limits_sample_when_capacity_is_short(self):
        rows = make_rows({"exp1-ts-P0-r1": 30, "exp1-ts-P0-r2": 30, "exp1-java-P0-r1": 30})
        sample = sample_findings.draw_sample(rows, size=20, max_per_run=4, seed=42)
        self.assertEqual(len(sample), 12)
        self.assertEqual(Counter(r["run_id"] for r in sample), {"exp1-ts-P0-r1": 4, "exp1-ts-P0-r2": 4, "exp1-java-P0-r1": 4})

    def test_same_seed_same_sample_different_seed_different_sample(self):
        rows = make_rows(EXP1_RUNS)
        key = lambda s: [(r["run_id"], r["rule_id"]) for r in s]
        first = sample_findings.draw_sample(rows, size=20, max_per_run=4, seed=42)
        second = sample_findings.draw_sample(rows, size=20, max_per_run=4, seed=42)
        other = sample_findings.draw_sample(rows, size=20, max_per_run=4, seed=7)
        self.assertEqual(key(first), key(second))
        self.assertNotEqual(key(first), key(other))

    def test_no_duplicates(self):
        sample = sample_findings.draw_sample(make_rows(EXP1_RUNS), size=20, max_per_run=4, seed=42)
        self.assertEqual(len({(r["run_id"], r["rule_id"]) for r in sample}), 20)

    def test_fewer_rows_than_size_takes_all(self):
        rows = make_rows({"exp1-ts-P0-r1": 7})
        sample = sample_findings.draw_sample(rows, size=20, max_per_run=4, seed=42)
        self.assertEqual(len(sample), 7)   # the cap does not apply when everything is taken

    def test_every_tool_and_language_is_represented(self):
        rows = make_rows({"exp1-ts-P0-r1": 40, "exp1-ts-P0-r2": 40, "exp1-ts-P1-r1": 40, "exp1-ts-P1-r2": 40,
                          "exp1-ts-P2-r1": 40, "exp1-ts-P2-r2": 40, "exp1-ts-P2-r3": 40, "exp1-java-P0-r1": 1})
        rows += make_rows({"exp2-copilot-gpt-r1": 1}, tool="sonarqube")
        sample = sample_findings.draw_sample(rows, size=20, max_per_run=4, seed=42)
        self.assertEqual(len(sample), 20)
        self.assertEqual({r["tool"] for r in sample}, {"semgrep", "sonarqube"})
        self.assertIn("exp1-java-P0-r1", {r["run_id"] for r in sample})

    def test_rows_are_copied_not_shared(self):
        rows = make_rows({"exp1-ts-P0-r1": 3})
        sample = sample_findings.draw_sample(rows, size=20)
        sample[0]["reviewer_note"] = "changed"
        self.assertTrue(all(r["reviewer_note"] == "" for r in rows))


class LanguageTests(unittest.TestCase):
    def test_language_from_results_then_run_id(self):
        self.assertEqual(sample_findings.language_of("exp1-java-P2-r3"), "java")
        self.assertEqual(sample_findings.language_of("exp1-ts-P0-r1"), "ts")
        self.assertEqual(sample_findings.language_of("exp2-copilot-gpt-r2"), "ts")
        self.assertEqual(sample_findings.language_of("pilot-ts-P0-r0"), "ts")
        self.assertEqual(sample_findings.language_of("something-else"), "")
        self.assertEqual(sample_findings.language_of("exp2-copilot-gpt-r2", {"exp2-copilot-gpt-r2": "java"}), "java")


class EndToEndTests(unittest.TestCase):
    def test_writes_review_sample_with_findings_columns_plus_sample_no(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            findings = root / "findings.csv"
            with findings.open("w", newline="", encoding="utf-8") as handle:
                writer = csv.DictWriter(handle, fieldnames=FINDINGS_COLUMNS)
                writer.writeheader()
                writer.writerows(make_rows(EXP1_RUNS))
            out = root / "review_sample.csv"
            with contextlib.redirect_stdout(io.StringIO()):
                rc = sample_findings.main(["--findings", str(findings), "--results", str(root / "missing.csv"),
                                           "--out", str(out), "--seed", "42", "--size", "20", "--max-per-run", "4"])
            self.assertEqual(rc, 0)
            with out.open(newline="", encoding="utf-8") as handle:
                reader = csv.DictReader(handle)
                written = list(reader)
                self.assertEqual(reader.fieldnames, FINDINGS_COLUMNS + ["sample_no"])
            self.assertEqual(len(written), 20)
            self.assertEqual([r["sample_no"] for r in written], [str(i) for i in range(1, 21)])
            self.assertLessEqual(max(Counter(r["run_id"] for r in written).values()), 4)

    def test_small_file_takes_all_rows(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            findings = root / "findings.csv"
            with findings.open("w", newline="", encoding="utf-8") as handle:
                writer = csv.DictWriter(handle, fieldnames=FINDINGS_COLUMNS)
                writer.writeheader()
                writer.writerows(make_rows({"exp1-ts-P0-r1": 5, "exp1-java-P0-r1": 6}))
            out = root / "review_sample.csv"
            with contextlib.redirect_stdout(io.StringIO()) as printed:
                sample_findings.main(["--findings", str(findings), "--results", str(root / "missing.csv"), "--out", str(out)])
            self.assertIn("only 11 rows", printed.getvalue())
            with out.open(newline="", encoding="utf-8") as handle:
                self.assertEqual(len(list(csv.DictReader(handle))), 11)

    def test_empty_findings_file_writes_header_only(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            findings = root / "findings.csv"
            findings.write_text(",".join(FINDINGS_COLUMNS) + "\n", encoding="utf-8")
            out = root / "review_sample.csv"
            with contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()):
                rc = sample_findings.main(["--findings", str(findings), "--results", str(root / "missing.csv"), "--out", str(out)])
            self.assertEqual(rc, 0)
            self.assertEqual(out.read_text(encoding="utf-8").strip(), ",".join(FINDINGS_COLUMNS + ["sample_no"]))


if __name__ == "__main__":
    unittest.main()
