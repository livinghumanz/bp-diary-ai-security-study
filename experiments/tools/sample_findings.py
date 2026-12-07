"""Draw the stratified random sample of scanner findings for the manual validity check.

Usage (from experiments/tools, or anywhere with absolute paths):
  python sample_findings.py                                   # seed 42, 20 findings, at most 4 per run
  python sample_findings.py --seed 42 --size 20 --max-per-run 4
  python sample_findings.py --findings ..\\results\\findings.csv --out ..\\results\\review_sample.csv

What it does:
  1. Reads results/findings.csv (one row per scanner finding, written by scan_run.py).
  2. Draws a random sample with a fixed seed, stratified by run: no single run_id contributes more than
     --max-per-run findings, and every tool and every language present in the file is represented by at least
     one finding. Language is taken from results/results.csv when it exists, otherwise from the run id
     (exp1-<lang>-..., Experiment 2 runs are TypeScript by protocol).
  3. Writes results/review_sample.csv with the same columns as findings.csv plus sample_no, and prints the
     sample as a table. The reviewer records the decision in findings.csv (see results/REVIEW_PROTOCOL.md).

If findings.csv holds fewer rows than --size, every row is taken and the script says so. The same seed on the
same findings.csv always gives the same sample. Standard library only.
"""
from __future__ import annotations

import argparse
import csv
import random
import sys
from collections import defaultdict
from pathlib import Path

RESULTS_DIR = Path(__file__).resolve().parent.parent / "results"
DEFAULT_SEED = 42
DEFAULT_SIZE = 20
DEFAULT_MAX_PER_RUN = 4
SAMPLE_COLUMN = "sample_no"
KNOWN_LANGUAGES = ("ts", "java", "js")


def read_csv(path: Path) -> tuple[list[str], list[dict]]:
    """Returns (column names, rows). An empty or missing file gives ([], [])."""
    if not path.exists() or path.stat().st_size == 0:
        return [], []
    with path.open(newline="", encoding="utf-8-sig") as handle:
        reader = csv.DictReader(handle)
        rows = list(reader)
        return list(reader.fieldnames or []), rows


def languages_from_results(path: Path) -> dict[str, str]:
    """run_id -> language from results.csv, if the file exists."""
    _, rows = read_csv(path)
    return {row.get("run_id", ""): row.get("language", "") for row in rows if row.get("run_id")}


def language_of(run_id: str, lang_by_run: dict[str, str] | None = None) -> str:
    """Language of a run: results.csv first, then the run id convention exp1-<lang>-<cond>-r<n>.
    Experiment 2 runs are TypeScript only by protocol. Unknown -> ''."""
    if lang_by_run and lang_by_run.get(run_id):
        return lang_by_run[run_id]
    parts = run_id.split("-")
    if len(parts) >= 2 and parts[1] in KNOWN_LANGUAGES:
        return parts[1]
    if parts and parts[0] == "exp2":
        return "ts"
    return ""


def draw_sample(rows: list[dict], size: int = DEFAULT_SIZE, max_per_run: int = DEFAULT_MAX_PER_RUN,
                seed: int = DEFAULT_SEED, lang_by_run: dict[str, str] | None = None) -> list[dict]:
    """Stratified random sample of findings. Returns copies of the chosen rows, in sample order.

    Rules, applied in this order with one seeded generator so the result is deterministic:
      1. If there are no more rows than `size`, all rows are returned (shuffled order).
      2. Representation: for every distinct value of `tool` and of the derived language, one finding with that
         value is chosen first, so every scanner and every language present in the file appears in the sample.
      3. Fill: rounds over the runs in random order, one finding per run per round, until `size` is reached.
      4. No run contributes more than `max_per_run` findings (also enforced in step 2).
    If the cap makes `size` unreachable, the sample is smaller; the caller reports that.
    """
    if size <= 0:
        return []
    rng = random.Random(seed)
    rows = [dict(row) for row in rows]
    if len(rows) <= size:
        rng.shuffle(rows)
        return rows

    by_run: dict[str, list[dict]] = defaultdict(list)
    for row in rows:
        by_run[row.get("run_id", "")].append(row)
    for run_id in sorted(by_run):
        rng.shuffle(by_run[run_id])

    chosen: list[dict] = []
    chosen_ids: set[int] = set()
    per_run: dict[str, int] = defaultdict(int)

    def take(row: dict) -> None:
        chosen.append(row)
        chosen_ids.add(id(row))
        per_run[row.get("run_id", "")] += 1

    def available(row: dict) -> bool:
        return id(row) not in chosen_ids and per_run[row.get("run_id", "")] < max_per_run

    # Step 2: one finding per distinct tool and per distinct language, in a fixed order.
    strata = [("tool", lambda r: r.get("tool", "")), ("language", lambda r: language_of(r.get("run_id", ""), lang_by_run))]
    for _, key in strata:
        values = sorted({key(r) for r in rows})
        for value in values:
            if len(chosen) >= size:
                break
            if any(key(r) == value for r in chosen):
                continue
            candidates = [r for run_id in sorted(by_run) for r in by_run[run_id] if key(r) == value and available(r)]
            if candidates:
                take(rng.choice(candidates))

    # Step 3: round-robin over runs in random order until the sample is full or nothing is left.
    run_ids = sorted(by_run)
    while len(chosen) < size:
        rng.shuffle(run_ids)
        progressed = False
        for run_id in run_ids:
            if len(chosen) >= size:
                break
            if per_run[run_id] >= max_per_run:
                continue
            for row in by_run[run_id]:
                if id(row) not in chosen_ids:
                    take(row)
                    progressed = True
                    break
        if not progressed:
            break
    return chosen


def number_sample(sample: list[dict]) -> list[dict]:
    return [{SAMPLE_COLUMN: str(i), **row} for i, row in enumerate(sample, start=1)]


def write_sample(path: Path, columns: list[str], sample: list[dict]) -> None:
    out_columns = list(columns) + [SAMPLE_COLUMN] if SAMPLE_COLUMN not in columns else list(columns)
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", newline="", encoding="utf-8") as handle:
        writer = csv.DictWriter(handle, fieldnames=out_columns, extrasaction="ignore")
        writer.writeheader()
        for row in sample:
            writer.writerow(row)


def format_table(sample: list[dict], columns=("sample_no", "run_id", "tool", "rule_id", "file", "line", "cwe", "owasp_category"),
                 max_width: int = 48) -> str:
    def cell(row: dict, column: str) -> str:
        value = str(row.get(column, "") or "")
        if len(value) > max_width:
            value = "..." + value[-(max_width - 3):]
        return value

    widths = {c: max(len(c), *(len(cell(r, c)) for r in sample)) if sample else len(c) for c in columns}
    header = "  ".join(c.ljust(widths[c]) for c in columns)
    rule = "  ".join("-" * widths[c] for c in columns)
    lines = [header, rule] + ["  ".join(cell(r, c).ljust(widths[c]) for c in columns) for r in sample]
    return "\n".join(lines)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--findings", default=str(RESULTS_DIR / "findings.csv"))
    parser.add_argument("--results", default=str(RESULTS_DIR / "results.csv"), help="results.csv, used for the language of each run")
    parser.add_argument("--out", default=str(RESULTS_DIR / "review_sample.csv"))
    parser.add_argument("--seed", type=int, default=DEFAULT_SEED)
    parser.add_argument("--size", type=int, default=DEFAULT_SIZE)
    parser.add_argument("--max-per-run", type=int, default=DEFAULT_MAX_PER_RUN)
    args = parser.parse_args(argv)

    findings_path = Path(args.findings)
    columns, rows = read_csv(findings_path)
    if not rows:
        print(f"no findings in {findings_path}; nothing to sample", file=sys.stderr)
        write_sample(Path(args.out), columns or ["run_id", "tool", "rule_id", "file", "line", "severity", "cwe",
                                                   "owasp_category", "true_positive", "reviewer_note"], [])
        return 0

    lang_by_run = languages_from_results(Path(args.results))
    sample = number_sample(draw_sample(rows, args.size, args.max_per_run, args.seed, lang_by_run))
    write_sample(Path(args.out), columns, sample)

    if len(rows) <= args.size:
        print(f"findings.csv has only {len(rows)} rows (sample size {args.size}): all of them are taken.")
    elif len(sample) < args.size:
        print(f"only {len(sample)} of {args.size} findings could be drawn with at most {args.max_per_run} per run "
              f"({len({r['run_id'] for r in rows})} runs).")
    else:
        print(f"{len(sample)} of {len(rows)} findings drawn (seed {args.seed}, at most {args.max_per_run} per run).")
    print(format_table(sample))
    print(f"\nwritten: {args.out}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
