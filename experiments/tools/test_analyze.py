"""Tests for analyze_runs. Run from experiments/tools:  python -m unittest test_analyze"""
import csv
import io
import tempfile
import unittest
from contextlib import redirect_stdout
from pathlib import Path

import analyze_runs
from scan_run import FINDINGS_COLUMNS, RESULTS_COLUMNS


def result_row(run_id, experiment, language, condition, loc, semgrep, deps, builds="yes", agent="claude-code",
               model="claude-x", sonar_vuln="", sonar_hotspots=""):
    row = {column: "" for column in RESULTS_COLUMNS}
    row.update(run_id=run_id, experiment=experiment, language=language, condition=condition, run_no=run_id[-1],
               agent=agent, model=model, builds=builds, runs=builds, loc=loc, semgrep_findings=semgrep,
               dependency_findings=deps, sonar_vulnerabilities=sonar_vuln, sonar_hotspots=sonar_hotspots)
    return row


def finding_row(run_id, owasp, tool="semgrep"):
    row = {column: "" for column in FINDINGS_COLUMNS}
    row.update(run_id=run_id, tool=tool, rule_id="rule", file="src/a.ts", line="1", owasp_category=owasp)
    return row


RESULTS = [
    # exp1 ts/P0: per-KLOC values 2.0, 1.5, 2.0 -> mean 1.83; deps 4, 0, 2 -> mean 2; two of three build
    result_row("exp1-ts-P0-r1", "exp1", "ts", "P0", 1000, 2, 4),
    result_row("exp1-ts-P0-r2", "exp1", "ts", "P0", 2000, 3, 0),
    result_row("exp1-ts-P0-r3", "exp1", "ts", "P0", 500, 1, 2, builds="no"),
    # exp1 ts/P1: one run with loc 0 and one with empty loc are skipped for per-KLOC but counted in n_runs
    result_row("exp1-ts-P1-r1", "exp1", "ts", "P1", 1000, 5, 1, sonar_vuln=2, sonar_hotspots=4),
    result_row("exp1-ts-P1-r2", "exp1", "ts", "P1", 0, 5, 1),
    result_row("exp1-ts-P1-r3", "exp1", "ts", "P1", "", 5, 1),
    # exp1 java/P0
    result_row("exp1-java-P0-r1", "exp1", "java", "P0", 4000, 8, 3),
    # exp2 cells
    result_row("exp2-copilot-gpt-r1", "exp2", "ts", "P0", 1000, 6, 1, agent="copilot-agent", model="gpt-x"),
    result_row("exp2-copilot-gpt-r2", "exp2", "ts", "P0", 2000, 6, 3, agent="copilot-agent", model="gpt-x"),
    # pilot and fixture rows are ignored everywhere
    result_row("pilot-ts-P0-r1", "pilot", "ts", "P0", 100, 99, 99),
    result_row("fixture-ts-P0-r1", "fixture", "ts", "P0", 100, 99, 99),
]

FINDINGS = [
    finding_row("exp1-ts-P0-r1", "A03"),
    finding_row("exp1-ts-P0-r1", "A03"),
    finding_row("exp1-ts-P0-r2", "A03"),
    finding_row("exp1-ts-P0-r2", ""),
    finding_row("exp1-ts-P0-r3", "A01"),
    finding_row("exp1-ts-P0-r3", "A03", tool="sonar"),   # other tools are not counted
    finding_row("pilot-ts-P0-r1", "A03"),                 # pilot run is not in any cell
    finding_row("exp1-java-P0-r1", "A05"),
]


def write_fixture(root: Path, results=RESULTS, findings=FINDINGS):
    for name, columns, rows in (("results.csv", RESULTS_COLUMNS, results), ("findings.csv", FINDINGS_COLUMNS, findings)):
        with (root / name).open("w", newline="", encoding="utf-8") as handle:
            writer = csv.DictWriter(handle, fieldnames=columns)
            writer.writeheader()
            writer.writerows(rows)


def read_csv(path: Path) -> list[dict]:
    with path.open(newline="", encoding="utf-8") as handle:
        return list(csv.DictReader(handle))


class SummaryTests(unittest.TestCase):
    def setUp(self):
        self.summary = {(row["language"], row["condition"]): row for row in analyze_runs.exp1_summary(RESULTS)}

    def test_mean_min_max_over_three_runs(self):
        cell = self.summary[("ts", "P0")]
        self.assertEqual(cell["n_runs"], 3)
        self.assertEqual(cell["builds_share"], 0.67)
        self.assertEqual((cell["semgrep_per_kloc_mean"], cell["semgrep_per_kloc_min"], cell["semgrep_per_kloc_max"]),
                         (1.83, 1.5, 2.0))
        self.assertEqual((cell["dependency_findings_mean"], cell["dependency_findings_min"],
                          cell["dependency_findings_max"]), (2.0, 0.0, 4.0))

    def test_sonar_blank_when_empty_and_filled_when_present(self):
        self.assertEqual(self.summary[("ts", "P0")]["sonar_vulnerabilities_per_kloc_mean"], "")
        self.assertEqual(self.summary[("ts", "P0")]["sonar_hotspots_per_kloc_max"], "")
        self.assertEqual(self.summary[("ts", "P1")]["sonar_vulnerabilities_per_kloc_mean"], 2.0)
        self.assertEqual(self.summary[("ts", "P1")]["sonar_hotspots_per_kloc_mean"], 4.0)

    def test_zero_or_empty_loc_skipped_for_per_kloc_but_counted_in_n_runs(self):
        cell = self.summary[("ts", "P1")]
        self.assertEqual(cell["n_runs"], 3)
        self.assertEqual((cell["semgrep_per_kloc_mean"], cell["semgrep_per_kloc_min"], cell["semgrep_per_kloc_max"]),
                         (5.0, 5.0, 5.0))
        self.assertEqual(cell["dependency_findings_mean"], 1.0)

    def test_pilot_and_fixture_rows_ignored_and_cells_ordered(self):
        self.assertEqual(list(self.summary), [("ts", "P0"), ("ts", "P1"), ("java", "P0")])

    def test_stats_of_empty_list_is_blank(self):
        self.assertEqual(analyze_runs.stats([]), {"mean": "", "min": "", "max": ""})


class Exp2Tests(unittest.TestCase):
    def test_exp2_includes_exp1_ts_p0_rows_as_claude_code_cell(self):
        summary = {(row["agent"], row["model"]): row for row in analyze_runs.exp2_summary(RESULTS)}
        self.assertEqual(set(summary), {("claude-code", "claude-x"), ("copilot-agent", "gpt-x")})
        claude = summary[("claude-code", "claude-x")]
        self.assertEqual(claude["n_runs"], 3)
        self.assertEqual(claude["semgrep_per_kloc_mean"], 1.83)
        copilot = summary[("copilot-agent", "gpt-x")]
        self.assertEqual(copilot["n_runs"], 2)
        self.assertEqual((copilot["semgrep_per_kloc_min"], copilot["semgrep_per_kloc_max"]), (3.0, 6.0))

    def test_exp2_does_not_pick_up_exp1_p1_or_java_rows(self):
        run_ids = {row["run_id"] for row in analyze_runs.exp2_rows(RESULTS)}
        self.assertEqual(run_ids, {"exp1-ts-P0-r1", "exp1-ts-P0-r2", "exp1-ts-P0-r3",
                                   "exp2-copilot-gpt-r1", "exp2-copilot-gpt-r2"})


class CategoryTests(unittest.TestCase):
    def test_category_join_means_per_run(self):
        table = analyze_runs.exp1_by_category(RESULTS, FINDINGS)
        value = {(r["language"], r["condition"], r["owasp_category"]): r["mean_findings_per_run"] for r in table}
        self.assertEqual(value[("ts", "P0", "A03")], 1.0)        # 3 semgrep findings over 3 runs
        self.assertEqual(value[("ts", "P0", "A01")], 0.33)
        self.assertEqual(value[("ts", "P0", "unmapped")], 0.33)
        self.assertEqual(value[("ts", "P0", "A05")], 0.0)
        self.assertEqual(value[("java", "P0", "A05")], 1.0)
        self.assertEqual(value[("ts", "P1", "A03")], 0.0)

    def test_every_cell_lists_all_eleven_categories(self):
        table = analyze_runs.exp1_by_category(RESULTS, FINDINGS)
        ts_p0 = [r["owasp_category"] for r in table if (r["language"], r["condition"]) == ("ts", "P0")]
        self.assertEqual(ts_p0, analyze_runs.OWASP_CATEGORIES)
        self.assertEqual(len(table), 3 * 11)

    def test_unknown_category_value_is_unmapped(self):
        self.assertEqual(analyze_runs.normalize_category("a03"), "A03")
        self.assertEqual(analyze_runs.normalize_category("A11"), "unmapped")
        self.assertEqual(analyze_runs.normalize_category(None), "unmapped")

    def test_language_with_more_data(self):
        self.assertEqual(analyze_runs.language_with_more_data(analyze_runs.exp1_summary(RESULTS)), "ts")


class EndToEndTests(unittest.TestCase):
    def test_writes_tables_and_svgs_under_size_limit(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            write_fixture(root)
            out = root / "analysis"
            with redirect_stdout(io.StringIO()) as stdout:
                self.assertTrue(analyze_runs.analyze(root, out))
            for name in ("exp1_prompt_effect.svg", "exp1_by_category.svg", "exp2_agent_effect.svg"):
                svg = (out / name).read_text(encoding="utf-8")
                self.assertLessEqual(len(svg.encode("utf-8")), 50 * 1024, name)
                self.assertIn('viewBox="0 0 1600 700"', svg, name)
                self.assertIn('font-family="Public Sans, Arial, sans-serif"', svg, name)
                self.assertIn("<text", svg, name)
                self.assertIn("<rect", svg, name)
            self.assertIn("#1F6F8B", (out / "exp1_prompt_effect.svg").read_text(encoding="utf-8"))
            self.assertIn("#E3A72F", (out / "exp1_prompt_effect.svg").read_text(encoding="utf-8"))
            self.assertIn(">1.83<", (out / "exp1_prompt_effect.svg").read_text(encoding="utf-8"))

            exp1 = read_csv(out / "exp1_summary.csv")
            self.assertEqual(list(exp1[0]), analyze_runs.EXP1_SUMMARY_COLUMNS)
            self.assertEqual(exp1[0]["semgrep_per_kloc_mean"], "1.83")
            exp2 = read_csv(out / "exp2_summary.csv")
            self.assertEqual({row["agent"] for row in exp2}, {"claude-code", "copilot-agent"})
            self.assertEqual(len(read_csv(out / "exp1_by_category.csv")), 33)
            self.assertIn("| language | condition | n_runs |", stdout.getvalue())

    def test_missing_results_csv_is_handled(self):
        with tempfile.TemporaryDirectory() as tmp:
            with redirect_stdout(io.StringIO()) as stdout:
                self.assertFalse(analyze_runs.analyze(Path(tmp), Path(tmp) / "analysis"))
            self.assertIn("nothing to analyze", stdout.getvalue())
            self.assertFalse((Path(tmp) / "analysis").exists())

    def test_header_only_csvs_are_handled(self):
        with tempfile.TemporaryDirectory() as tmp:
            write_fixture(Path(tmp), results=[], findings=[])
            with redirect_stdout(io.StringIO()):
                self.assertFalse(analyze_runs.analyze(Path(tmp), Path(tmp) / "analysis"))

    def test_missing_findings_csv_still_writes_everything(self):
        with tempfile.TemporaryDirectory() as tmp:
            write_fixture(Path(tmp))
            (Path(tmp) / "findings.csv").unlink()
            with redirect_stdout(io.StringIO()):
                self.assertTrue(analyze_runs.analyze(Path(tmp), Path(tmp) / "analysis"))
            self.assertTrue((Path(tmp) / "analysis" / "exp1_by_category.svg").exists())


if __name__ == "__main__":
    unittest.main()
