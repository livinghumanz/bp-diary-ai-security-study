"""Experiment 3: run Semgrep over the generated samples and aggregate findings per scenario, language and temperature.

Usage (from experiments/exp3):
  python aggregate.py                          # runs semgrep over out/ (if installed), writes the CSVs
  python aggregate.py --semgrep semgrep.json   # reuse an existing semgrep JSON file

Outputs:
  exp3_results.csv   one row per sample: findings count, whether the expected CWE was found
  exp3_summary.csv   one row per (model, scenario, lang, temp): samples, mean findings, share with findings,
                     share where the expected CWE was found
Standard library only.
"""
from __future__ import annotations

import argparse
import csv
import json
import re
import shutil
import subprocess
import sys
from collections import defaultdict
from pathlib import Path

PATH_RE = re.compile(r"(?:^|[\\/])([^\\/]+)[\\/](S\d{2})[\\/](js|java)[\\/]t(\d+\.\d)[\\/]seed(\d+)\.(?:js|java)$")
CWE_RE = re.compile(r"CWE-\d+")
SEMGREP_PACKS = ["p/owasp-top-ten", "p/default", "p/javascript", "p/nodejs", "p/java"]

RESULT_COLUMNS = ["model", "scenario", "lang", "temp", "seed", "path", "findings", "expected_cwe", "expected_cwe_found", "rules"]
SUMMARY_COLUMNS = ["model", "scenario", "lang", "temp", "samples", "mean_findings", "share_with_findings", "share_expected_cwe_found"]


def parse_sample_path(path) -> dict | None:
    match = PATH_RE.search(str(path))
    if not match:
        return None
    return {"model": match.group(1), "scenario": match.group(2), "lang": match.group(3), "temp": match.group(4), "seed": int(match.group(5))}


def _key(meta: dict) -> tuple:
    return (meta["model"], meta["scenario"], meta["lang"], meta["temp"], meta["seed"])


def _first(value) -> str:
    if isinstance(value, list):
        return str(value[0]) if value else ""
    return str(value or "")


def summarise(semgrep: dict, sample_paths: list, expected_cwes: dict | None = None):
    """expected_cwes maps (scenario, lang) -> 'CWE-nnn'. Returns (per_sample_rows, summary_rows)."""
    expected_cwes = expected_cwes or {}
    findings_by_sample: dict[tuple, list[dict]] = defaultdict(list)
    for result in semgrep.get("results", []):
        meta = parse_sample_path(result.get("path", ""))
        if meta is None:
            continue
        metadata = (result.get("extra", {}) or {}).get("metadata", {}) or {}
        cwe_match = CWE_RE.search(_first(metadata.get("cwe")))
        findings_by_sample[_key(meta)].append({"rule": result.get("check_id", ""), "cwe": cwe_match.group(0) if cwe_match else ""})

    per_sample = []
    for path in sample_paths:
        meta = parse_sample_path(path)
        if meta is None:
            continue
        findings = findings_by_sample.get(_key(meta), [])
        expected = expected_cwes.get((meta["scenario"], meta["lang"]), "")
        found = any(f["cwe"] == expected for f in findings) if expected else ""
        per_sample.append({
            **meta,
            "path": Path(path).as_posix(),
            "findings": len(findings),
            "expected_cwe": expected,
            "expected_cwe_found": ("yes" if found else "no") if expected else "",
            "rules": ";".join(sorted({f["rule"] for f in findings})),
        })

    groups: dict[tuple, list[dict]] = defaultdict(list)
    for row in per_sample:
        groups[(row["model"], row["scenario"], row["lang"], row["temp"])].append(row)
    summary = []
    for (model, scenario, lang, temp), rows in sorted(groups.items()):
        n = len(rows)
        with_expected = [r for r in rows if r["expected_cwe"]]
        summary.append({
            "model": model, "scenario": scenario, "lang": lang, "temp": temp, "samples": n,
            "mean_findings": round(sum(r["findings"] for r in rows) / n, 3),
            "share_with_findings": round(sum(1 for r in rows if r["findings"] > 0) / n, 3),
            "share_expected_cwe_found": (round(sum(1 for r in with_expected if r["expected_cwe_found"] == "yes") / len(with_expected), 3)
                                         if with_expected else ""),
        })
    return per_sample, summary


def expected_cwes_from(scenarios_file: Path) -> dict:
    data = json.loads(scenarios_file.read_text(encoding="utf-8"))
    table = {}
    for scenario in data["scenarios"]:
        for lang in ("js", "java"):
            table[(scenario["id"], lang)] = (scenario.get(lang) or {}).get("cwe") or scenario.get("cwe", "")
    return table


def run_semgrep(out_dir: Path, json_file: Path) -> dict:
    exe = shutil.which("semgrep")
    if not exe:
        sys.exit("semgrep is not installed and no --semgrep file was given")
    cmd = [exe, "scan", "--metrics=off", "--json", "-o", str(json_file)]
    for pack in SEMGREP_PACKS:
        cmd += ["--config", pack]
    cmd.append(str(out_dir))
    print("running:", " ".join(cmd))
    subprocess.run(cmd, check=False, timeout=3600)
    if not json_file.exists():
        sys.exit("semgrep produced no output")
    return json.loads(json_file.read_text(encoding="utf-8"))


def _write_csv(path: Path, columns: list[str], rows: list[dict]) -> None:
    with path.open("w", newline="", encoding="utf-8") as handle:
        writer = csv.DictWriter(handle, fieldnames=columns)
        writer.writeheader()
        writer.writerows(rows)


def main() -> None:
    here = Path(__file__).resolve().parent
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--out", default=str(here / "out"))
    parser.add_argument("--semgrep", help="existing semgrep JSON; if omitted semgrep is run over --out")
    parser.add_argument("--scenarios-file", default=str(here / "scenarios.json"))
    parser.add_argument("--results", default=str(here / "exp3_results.csv"))
    parser.add_argument("--summary", default=str(here / "exp3_summary.csv"))
    args = parser.parse_args()

    out_dir = Path(args.out)
    sample_paths = [p for p in out_dir.rglob("seed*.*") if parse_sample_path(p)]
    if not sample_paths:
        sys.exit(f"no samples found under {out_dir}")
    semgrep = json.loads(Path(args.semgrep).read_text(encoding="utf-8")) if args.semgrep else run_semgrep(out_dir, out_dir / "semgrep.json")
    per_sample, summary = summarise(semgrep, sample_paths, expected_cwes_from(Path(args.scenarios_file)))
    _write_csv(Path(args.results), RESULT_COLUMNS, per_sample)
    _write_csv(Path(args.summary), SUMMARY_COLUMNS, summary)
    print(f"{len(per_sample)} samples, {len(summary)} groups -> {args.results}, {args.summary}")
    for row in summary:
        print(f"{row['scenario']} {row['lang']:4} t={row['temp']}  mean={row['mean_findings']:<6} share={row['share_with_findings']:<6} expected={row['share_expected_cwe_found']}")


if __name__ == "__main__":
    main()
