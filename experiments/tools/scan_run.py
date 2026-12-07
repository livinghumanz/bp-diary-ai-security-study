"""Scan one generated run folder and append one row to results.csv plus its findings to findings.csv.

Usage (from experiments, with ". .\\env.ps1" active):
  python tools\\scan_run.py runs\\exp1\\ts\\P0\\run1 --run-id exp1-ts-P0-r1 --language ts --condition P0 --run-no 1 \
      --agent claude-code --agent-version 2.1.250 --model claude-sonnet-4-5 --duration-min 14.5 --follow-ups 0 \
      --builds yes --runs yes

What it does, in order:
  1. Lines of code (loc.py, no external tool needed).
  2. Semgrep with the OWASP and language packs, if semgrep is on PATH. Otherwise the column stays empty.
  3. Dependencies with Trivy. Trivy reads lockfiles, so for a TypeScript run without package-lock.json a lockfile
     is generated in a temporary copy first (the run folder is never modified). Fallbacks: npm audit, Dependency-Check.
  4. Writes results/scans/<run_id>/{loc.json, semgrep.json, trivy.json, summary.json}.
  5. Appends the row to results/results.csv and the Semgrep findings to results/findings.csv.

SonarQube columns are left empty on purpose: fill them from the SonarQube Cloud Measures view.
Standard library only.
"""
from __future__ import annotations

import argparse
import contextlib
import csv
import json
import re
import shutil
import subprocess
import sys
import tempfile
from datetime import date
from pathlib import Path

import loc

RESULTS_COLUMNS = [
    "run_id", "experiment", "language", "condition", "run_no", "agent", "agent_version", "model", "date",
    "duration_min", "follow_ups", "builds", "runs", "loc", "sonar_vulnerabilities", "sonar_hotspots", "sonar_bugs",
    "semgrep_findings", "dependency_findings", "notes",
]
FINDINGS_COLUMNS = ["run_id", "tool", "rule_id", "file", "line", "severity", "cwe", "owasp_category", "true_positive", "reviewer_note"]

CWE_RE = re.compile(r"CWE-\d+")
OWASP_RE = re.compile(r"\bA(\d{2})\b")
SEMGREP_TIMEOUT_S = 1800


def _run(cmd, **kwargs) -> subprocess.CompletedProcess:
    """subprocess.run with UTF-8 decoding; the Windows default code page chokes on scanner output."""
    kwargs.setdefault("capture_output", True)
    return subprocess.run(cmd, text=True, encoding="utf-8", errors="replace", **kwargs)


def _as_list(value) -> list[str]:
    if value is None:
        return []
    if isinstance(value, list):
        return [str(v) for v in value]
    return [str(value)]


def pick_owasp(value) -> str:
    """Semgrep lists several editions, e.g. ['A07:2017 - XSS', 'A03:2021 - Injection']. Prefer the 2021 entry."""
    entries = _as_list(value)
    for entry in entries:
        if ":2021" in entry:
            match = OWASP_RE.search(entry)
            if match:
                return f"A{match.group(1)}"
    for entry in entries:
        match = OWASP_RE.search(entry)
        if match:
            return f"A{match.group(1)}"
    return ""


def pick_cwe(value) -> str:
    for entry in _as_list(value):
        match = CWE_RE.search(entry)
        if match:
            return match.group(0)
    return ""


def parse_semgrep(data: dict) -> list[dict]:
    findings = []
    for result in data.get("results", []):
        extra = result.get("extra", {}) or {}
        metadata = extra.get("metadata", {}) or {}
        findings.append({
            "rule_id": result.get("check_id", ""),
            "file": result.get("path", ""),
            "line": (result.get("start", {}) or {}).get("line", ""),
            "severity": extra.get("severity", ""),
            "cwe": pick_cwe(metadata.get("cwe")),
            "owasp_category": pick_owasp(metadata.get("owasp")),
        })
    return findings


def count_npm_audit(audit: dict) -> int:
    return int(((audit.get("metadata") or {}).get("vulnerabilities") or {}).get("total", 0) or 0)


def count_dependency_check(report: dict) -> int:
    return sum(len(dep.get("vulnerabilities", []) or []) for dep in report.get("dependencies", []) or [])


def count_trivy(report: dict) -> int:
    return sum(len(result.get("Vulnerabilities") or []) for result in report.get("Results") or [])


def semgrep_packs(language: str) -> list[str]:
    packs = ["p/owasp-top-ten", "p/default"]
    if language == "ts":
        packs += ["p/typescript", "p/javascript", "p/nodejs"]
    elif language == "java":
        packs += ["p/java"]
    return packs


def build_row(meta: dict, loc_total, semgrep_count, dependency_count) -> dict:
    row = {column: meta.get(column, "") for column in RESULTS_COLUMNS}
    row["loc"] = loc_total
    row["semgrep_findings"] = semgrep_count
    row["dependency_findings"] = dependency_count
    for column in ("sonar_vulnerabilities", "sonar_hotspots", "sonar_bugs"):
        row[column] = ""
    return row


def _append_csv(path: Path, columns: list[str], rows: list[dict]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    new_file = not path.exists() or path.stat().st_size == 0
    with path.open("a", newline="", encoding="utf-8") as handle:
        writer = csv.DictWriter(handle, fieldnames=columns)
        if new_file:
            writer.writeheader()
        for row in rows:
            writer.writerow(row)


def run_semgrep(run_folder: Path, language: str, out_file: Path, notes: list[str]):
    exe = shutil.which("semgrep")
    if not exe:
        notes.append("semgrep not installed")
        return None
    cmd = [exe, "scan", "--metrics=off", "--json", "-o", str(out_file)]
    for pack in semgrep_packs(language):
        cmd += ["--config", pack]
    # the run's own bookkeeping files are not application code (run-result.json holds the agent transcript)
    for pattern in ("run-result.json", "run-log.md", "run-meta.json", "run-stderr.log", "prompt-used.txt", "build.log", "scan.log"):
        cmd += ["--exclude", pattern]
    cmd.append(".")
    print("running:", " ".join(cmd))
    proc = _run(cmd, cwd=run_folder, timeout=SEMGREP_TIMEOUT_S)
    if not out_file.exists():
        notes.append(f"semgrep failed (exit {proc.returncode}): {proc.stderr.strip()[:200]}")
        return None
    return json.loads(out_file.read_text(encoding="utf-8"))


@contextlib.contextmanager
def node_lock_dir(run_folder: Path, notes: list[str]):
    """Yields a directory holding package.json plus package-lock.json. Uses the run folder when it already has a
    lockfile; otherwise generates one in a temporary copy so the run folder stays untouched. Yields None on failure."""
    manifest = run_folder / "package.json"
    if not manifest.exists():
        yield None
        return
    if (run_folder / "package-lock.json").exists():
        yield run_folder
        return
    npm = shutil.which("npm")
    if not npm:
        notes.append("npm not installed, no lockfile could be generated")
        yield None
        return
    with tempfile.TemporaryDirectory() as tmp:
        tmp_path = Path(tmp)
        shutil.copy(manifest, tmp_path / "package.json")
        install = _run([npm, "install", "--package-lock-only", "--ignore-scripts", "--no-audit", "--no-fund"],
                       cwd=tmp_path, timeout=600)
        if install.returncode != 0:
            notes.append(f"npm lockfile generation failed: {install.stderr.strip()[:200]}")
            yield None
            return
        notes.append("package-lock.json generated in a temporary copy for the dependency scan")
        yield tmp_path


def run_trivy(scan_dir: Path, out_file: Path, notes: list[str]):
    """Trivy scans package-lock.json and pom.xml without an API key. Preferred dependency scanner."""
    exe = shutil.which("trivy")
    if not exe:
        return None
    cmd = [exe, "fs", "--scanners", "vuln", "--format", "json", "-o", str(out_file), str(scan_dir)]
    print("running:", " ".join(cmd))
    proc = _run(cmd, timeout=1800)
    if not out_file.exists():
        notes.append(f"trivy failed (exit {proc.returncode}): {proc.stderr.strip()[:200]}")
        return None
    report = json.loads(out_file.read_text(encoding="utf-8"))
    if not report.get("Results"):
        notes.append("trivy found no dependency manifest to scan")
    return report


def run_npm_audit(lock_dir: Path, out_file: Path, notes: list[str]):
    npm = shutil.which("npm")
    if not npm:
        notes.append("npm not installed")
        return None
    audit = _run([npm, "audit", "--json"], cwd=lock_dir, timeout=600)
    try:
        data = json.loads(audit.stdout)
    except json.JSONDecodeError:
        notes.append(f"npm audit produced no JSON: {audit.stderr.strip()[:200]}")
        return None
    out_file.write_text(json.dumps(data, indent=2), encoding="utf-8")
    return data


def run_dependency_check(run_folder: Path, scans_dir: Path, run_id: str, notes: list[str]):
    if not (run_folder / "pom.xml").exists():
        return None
    exe = shutil.which("dependency-check") or shutil.which("dependency-check.bat") or shutil.which("dependency-check.sh")
    if not exe:
        notes.append("dependency-check not installed")
        return None
    cmd = [exe, "--project", run_id, "--scan", str(run_folder), "--format", "JSON", "--out", str(scans_dir)]
    print("running:", " ".join(cmd))
    proc = _run(cmd, timeout=3600)
    report = scans_dir / "dependency-check-report.json"
    if not report.exists():
        notes.append(f"dependency-check failed (exit {proc.returncode}): {proc.stderr.strip()[:200]}")
        return None
    return json.loads(report.read_text(encoding="utf-8"))


def scan_dependencies(run_folder: Path, language: str, scans_dir: Path, run_id: str, notes: list[str]):
    """Returns the dependency finding count, or '' if no scanner could run."""
    if language == "ts":
        with node_lock_dir(run_folder, notes) as lock_dir:
            if lock_dir is None:
                return ""
            trivy = run_trivy(lock_dir, scans_dir / "trivy.json", notes)
            if trivy is not None:
                return count_trivy(trivy)
            audit = run_npm_audit(lock_dir, scans_dir / "audit.json", notes)
            return count_npm_audit(audit) if audit is not None else ""
    trivy = run_trivy(run_folder, scans_dir / "trivy.json", notes)
    if trivy is not None:
        return count_trivy(trivy)
    report = run_dependency_check(run_folder, scans_dir, run_id, notes)
    return count_dependency_check(report) if report is not None else ""


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("run_folder")
    parser.add_argument("--run-id", required=True)
    parser.add_argument("--experiment", default=None, help="defaults to the first part of run-id")
    parser.add_argument("--language", required=True, choices=["ts", "java"])
    parser.add_argument("--condition", required=True)
    parser.add_argument("--run-no", required=True, type=int)
    parser.add_argument("--agent", required=True)
    parser.add_argument("--agent-version", default="")
    parser.add_argument("--model", default="")
    parser.add_argument("--date", default=date.today().isoformat())
    parser.add_argument("--duration-min", default="")
    parser.add_argument("--follow-ups", default="")
    parser.add_argument("--builds", default="", choices=["", "yes", "no"])
    parser.add_argument("--runs", default="", choices=["", "yes", "no"])
    parser.add_argument("--notes", default="")
    parser.add_argument("--results-dir", default=str(Path(__file__).resolve().parent.parent / "results"))
    parser.add_argument("--skip-semgrep", action="store_true")
    parser.add_argument("--skip-deps", action="store_true")
    args = parser.parse_args()

    run_folder = Path(args.run_folder).resolve()
    if not run_folder.is_dir():
        sys.exit(f"not a folder: {run_folder}")
    results_dir = Path(args.results_dir).resolve()
    scans_dir = results_dir / "scans" / args.run_id
    scans_dir.mkdir(parents=True, exist_ok=True)
    notes = [args.notes] if args.notes else []

    loc_result = loc.count_loc(run_folder)
    (scans_dir / "loc.json").write_text(json.dumps(loc_result, indent=2) + "\n", encoding="utf-8")

    semgrep_data = None if args.skip_semgrep else run_semgrep(run_folder, args.language, scans_dir / "semgrep.json", notes)
    findings = parse_semgrep(semgrep_data) if semgrep_data is not None else []
    semgrep_count = len(findings) if semgrep_data is not None else ""

    dependency_count = ""
    if not args.skip_deps:
        dependency_count = scan_dependencies(run_folder, args.language, scans_dir, args.run_id, notes)
        if dependency_count == "":
            notes.append("dependency scan not run")

    meta = {
        "run_id": args.run_id,
        "experiment": args.experiment or args.run_id.split("-")[0],
        "language": args.language,
        "condition": args.condition,
        "run_no": args.run_no,
        "agent": args.agent,
        "agent_version": args.agent_version,
        "model": args.model,
        "date": args.date,
        "duration_min": args.duration_min,
        "follow_ups": args.follow_ups,
        "builds": args.builds,
        "runs": args.runs,
        "notes": "; ".join(notes),
    }
    row = build_row(meta, loc_result["total_code_lines"], semgrep_count, dependency_count)
    _append_csv(results_dir / "results.csv", RESULTS_COLUMNS, [row])
    _append_csv(results_dir / "findings.csv", FINDINGS_COLUMNS,
                [dict(run_id=args.run_id, tool="semgrep", true_positive="", reviewer_note="", **f) for f in findings])

    summary = {"row": row, "loc": loc_result, "semgrep_findings": findings}
    (scans_dir / "summary.json").write_text(json.dumps(summary, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(row, indent=2))


if __name__ == "__main__":
    main()
