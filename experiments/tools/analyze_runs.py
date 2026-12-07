"""Aggregate the experiment results into summary tables, an OWASP category table and SVG charts.

Usage (from experiments/tools):
  python analyze_runs.py [--results-dir ../results] [--out-dir ../results/analysis]

Reads results/results.csv (one row per run) and results/findings.csv (one row per scanner finding) and writes
  exp1_summary.csv        per (language, condition): n_runs, builds_share, Semgrep findings per 1,000 LOC
                          (mean/min/max), dependency findings (mean/min/max), SonarQube vulnerabilities and
                          hotspots per 1,000 LOC (mean/min/max; blank until the Sonar columns are filled)
  exp2_summary.csv        the same metrics per (agent, model); the exp1 ts/P0 runs form the claude-code cell
  exp1_by_category.csv    per (language, condition, OWASP category A01..A10 or "unmapped"): mean Semgrep
                          findings per run
  exp1_prompt_effect.svg  grouped bars: mean Semgrep findings per KLOC by condition, one bar per language,
                          with a thin min-max range line
  exp1_by_category.svg    stacked bars per condition, split by OWASP category, for the language with more runs
  exp2_agent_effect.svg   one bar per agent + model cell
and prints exp1_summary and exp2_summary to stdout as markdown tables.

Rules: rows whose experiment is not exp1 or exp2 (pilot, fixture) are ignored. Rows with an empty or zero loc,
or an empty count column, are skipped for the per-KLOC metrics but still counted in n_runs. builds_share is
the share of runs with builds == yes. All numbers are rounded to 2 decimals. If results.csv is missing or
empty the script prints a message and exits 0.

Standard library only; the charts are hand-written SVG (viewBox 1600x700, under 50 KB each).
"""
from __future__ import annotations

import argparse
import csv
import html
import math
from collections import Counter, defaultdict
from pathlib import Path

EXP1_LANGUAGES = ["ts", "java"]
EXP1_CONDITIONS = ["P0", "P1", "P2"]
OWASP_CATEGORIES = [f"A{i:02d}" for i in range(1, 11)] + ["unmapped"]

STAT_NAMES = ("mean", "min", "max")
METRIC_NAMES = ["semgrep_per_kloc", "dependency_findings", "sonar_vulnerabilities_per_kloc", "sonar_hotspots_per_kloc"]
SUMMARY_COLUMNS = ["n_runs", "builds_share"] + [f"{metric}_{stat}" for metric in METRIC_NAMES for stat in STAT_NAMES]
EXP1_SUMMARY_COLUMNS = ["language", "condition"] + SUMMARY_COLUMNS
EXP2_SUMMARY_COLUMNS = ["agent", "model"] + SUMMARY_COLUMNS
CATEGORY_COLUMNS = ["language", "condition", "owasp_category", "mean_findings_per_run"]

# Chart style
COLOR_TS = "#1F6F8B"
COLOR_JAVA = "#E3A72F"
COLOR_TEXT = "#1B2233"
COLOR_GRID = "#D5D9E0"
CATEGORY_COLORS = ["#1F6F8B", "#E3A72F", "#C8553D", "#5B8C5A", "#7A5195", "#EF8354",
                   "#2A9D8F", "#B56576", "#6C757D", "#8AB17D", "#A9B4C2"]
FONT = "Public Sans, Arial, sans-serif"
VIEW_W, VIEW_H = 1600, 700
PLOT_LEFT, PLOT_RIGHT, PLOT_TOP, PLOT_BOTTOM = 120, 1560, 120, 600
SVG_SIZE_LIMIT = 50 * 1024


# ---------------------------------------------------------------- reading and filtering

def read_csv(path: Path) -> list[dict]:
    """Rows of a CSV file as dicts; [] when the file is missing or has no data rows."""
    if not path.is_file():
        return []
    with path.open(newline="", encoding="utf-8") as handle:
        return list(csv.DictReader(handle))


def to_float(value) -> float | None:
    try:
        return float(str(value).strip())
    except (TypeError, ValueError):
        return None


def per_kloc(row: dict, column: str) -> float | None:
    """count / loc * 1000, or None when loc is empty or zero or the count column is empty."""
    loc = to_float(row.get("loc"))
    count = to_float(row.get(column))
    if not loc or count is None:
        return None
    return count / loc * 1000


METRICS = {
    "semgrep_per_kloc": lambda row: per_kloc(row, "semgrep_findings"),
    "dependency_findings": lambda row: to_float(row.get("dependency_findings")),
    "sonar_vulnerabilities_per_kloc": lambda row: per_kloc(row, "sonar_vulnerabilities"),
    "sonar_hotspots_per_kloc": lambda row: per_kloc(row, "sonar_hotspots"),
}


def is_exp1(row: dict) -> bool:
    return (row.get("experiment") == "exp1" and row.get("language") in EXP1_LANGUAGES
            and row.get("condition") in EXP1_CONDITIONS)


def is_claude_code_cell(row: dict) -> bool:
    """The exp1 ts/P0 runs double as the claude-code + Claude cell of experiment 2."""
    return row.get("experiment") == "exp1" and row.get("language") == "ts" and row.get("condition") == "P0"


def exp1_rows(rows: list[dict]) -> list[dict]:
    return [row for row in rows if is_exp1(row)]


def exp2_rows(rows: list[dict]) -> list[dict]:
    """exp2 rows plus the exp1 ts/P0 rows, de-duplicated by run_id."""
    seen, selected = set(), []
    for row in rows:
        if (row.get("experiment") == "exp2" or is_claude_code_cell(row)) and row.get("run_id") not in seen:
            seen.add(row.get("run_id"))
            selected.append(row)
    return selected


def group_by(rows: list[dict], key) -> dict:
    groups = defaultdict(list)
    for row in rows:
        groups[key(row)].append(row)
    return groups


# ---------------------------------------------------------------- summaries

def stats(values: list[float]) -> dict:
    if not values:
        return {stat: "" for stat in STAT_NAMES}
    return {"mean": round(sum(values) / len(values), 2), "min": round(min(values), 2), "max": round(max(values), 2)}


def summarize_cell(rows: list[dict]) -> dict:
    """n_runs, builds_share and mean/min/max of every metric over the runs of one cell."""
    built = sum(1 for row in rows if (row.get("builds") or "").strip().lower() == "yes")
    cell = {"n_runs": len(rows), "builds_share": round(built / len(rows), 2)}
    for name, extract in METRICS.items():
        values = [value for value in (extract(row) for row in rows) if value is not None]
        for stat, value in stats(values).items():
            cell[f"{name}_{stat}"] = value
    return cell


def exp1_summary(rows: list[dict]) -> list[dict]:
    cells = group_by(exp1_rows(rows), lambda row: (row["language"], row["condition"]))
    return [{"language": language, "condition": condition, **summarize_cell(cells[(language, condition)])}
            for language in EXP1_LANGUAGES for condition in EXP1_CONDITIONS if (language, condition) in cells]


def exp2_summary(rows: list[dict]) -> list[dict]:
    cells = group_by(exp2_rows(rows), lambda row: (row.get("agent", ""), row.get("model", "")))
    return [{"agent": agent, "model": model, **summarize_cell(cell_rows)}
            for (agent, model), cell_rows in sorted(cells.items())]


def normalize_category(value) -> str:
    value = (value or "").strip().upper()
    return value if value in OWASP_CATEGORIES else "unmapped"


def exp1_by_category(results: list[dict], findings: list[dict]) -> list[dict]:
    """Mean Semgrep findings per run for every (language, condition, OWASP category) of experiment 1."""
    cells = group_by(exp1_rows(results), lambda row: (row["language"], row["condition"]))
    cell_of_run = {row["run_id"]: key for key, rows in cells.items() for row in rows}
    counts = Counter()
    for finding in findings:
        key = cell_of_run.get(finding.get("run_id"))
        if finding.get("tool") == "semgrep" and key is not None:
            counts[(key, normalize_category(finding.get("owasp_category")))] += 1
    table = []
    for language in EXP1_LANGUAGES:
        for condition in EXP1_CONDITIONS:
            key = (language, condition)
            if key not in cells:
                continue
            for category in OWASP_CATEGORIES:
                mean = round(counts[(key, category)] / len(cells[key]), 2)
                table.append({"language": language, "condition": condition, "owasp_category": category,
                              "mean_findings_per_run": mean})
    return table


# ---------------------------------------------------------------- output tables

def write_csv(path: Path, columns: list[str], rows: list[dict]) -> None:
    with path.open("w", newline="", encoding="utf-8") as handle:
        writer = csv.DictWriter(handle, fieldnames=columns)
        writer.writeheader()
        writer.writerows(rows)


def markdown_table(columns: list[str], rows: list[dict]) -> str:
    lines = ["| " + " | ".join(columns) + " |", "|" + "---|" * len(columns)]
    for row in rows:
        lines.append("| " + " | ".join(str(row.get(column, "")) for column in columns) + " |")
    return "\n".join(lines)


# ---------------------------------------------------------------- SVG primitives

def format_number(value: float) -> str:
    return f"{round(value, 2):g}"


def svg_text(x, y, text, size=18, anchor="start", weight="normal", fill=COLOR_TEXT) -> str:
    return (f'<text x="{x:.1f}" y="{y:.1f}" font-family="{FONT}" font-size="{size}" font-weight="{weight}" '
            f'fill="{fill}" text-anchor="{anchor}">{html.escape(str(text))}</text>')


def svg_rect(x, y, width, height, fill) -> str:
    return f'<rect x="{x:.1f}" y="{y:.1f}" width="{width:.1f}" height="{height:.1f}" fill="{fill}"/>'


def svg_line(x1, y1, x2, y2, stroke=COLOR_TEXT, width=1.5) -> str:
    return f'<line x1="{x1:.1f}" y1="{y1:.1f}" x2="{x2:.1f}" y2="{y2:.1f}" stroke="{stroke}" stroke-width="{width}"/>'


def svg_document(elements: list[str], title: str) -> str:
    head = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {VIEW_W} {VIEW_H}" width="{VIEW_W}" '
            f'height="{VIEW_H}" role="img" aria-label="{html.escape(title)}">')
    return "\n".join([head, *elements, "</svg>", ""])


def contrast_color(hex_color: str) -> str:
    """White on dark fills, the text color on light fills."""
    r, g, b = (int(hex_color[i:i + 2], 16) for i in (1, 3, 5))
    luminance = 0.299 * r + 0.587 * g + 0.114 * b
    return "#FFFFFF" if luminance < 150 else COLOR_TEXT


def nice_ceiling(value: float) -> float:
    """Smallest 'round' number (1, 2, 2.5, 3, 4, 5, 6, 8 times a power of ten) at or above value."""
    if value <= 0:
        return 1.0
    magnitude = 10 ** math.floor(math.log10(value))
    for step in (1, 2, 2.5, 3, 4, 5, 6, 8, 10):
        if step * magnitude >= value:
            return step * magnitude
    return 10 * magnitude


def y_scale(max_value: float):
    """Returns (axis top value, function mapping a value to a y pixel)."""
    top = nice_ceiling(max_value * 1.12)

    def to_y(value: float) -> float:
        return PLOT_BOTTOM - value / top * (PLOT_BOTTOM - PLOT_TOP)

    return top, to_y


def chart_frame(title: str, y_label: str, y_top: float, to_y, ticks: int = 5) -> list[str]:
    """Title, y-axis label, horizontal grid lines with tick labels and the baseline."""
    elements = [svg_text(40, 52, title, size=28, weight="bold"), svg_text(40, PLOT_TOP - 24, y_label, size=18)]
    for i in range(ticks + 1):
        value = y_top * i / ticks
        y = to_y(value)
        elements.append(svg_line(PLOT_LEFT, y, PLOT_RIGHT, y, stroke=COLOR_GRID, width=1))
        elements.append(svg_text(PLOT_LEFT - 14, y + 6, format_number(value), size=16, anchor="end"))
    elements.append(svg_line(PLOT_LEFT, PLOT_BOTTOM, PLOT_RIGHT, PLOT_BOTTOM))
    return elements


def legend(entries: list[tuple[str, str]], y: float = 90) -> list[str]:
    """Colour swatches with labels, laid out right-to-left so the block ends at the plot's right edge."""
    elements, x = [], PLOT_RIGHT
    for label, color in reversed(entries):
        x -= 30 + len(label) * 9.5
        elements.append(svg_rect(x, y - 15, 20, 20, color))
        elements.append(svg_text(x + 28, y + 1, label, size=17))
        x -= 28
    return elements


def empty_chart(title: str) -> str:
    return svg_document([svg_text(40, 52, title, size=28, weight="bold"),
                         svg_text(VIEW_W / 2, VIEW_H / 2, "no data", size=28, anchor="middle")], title)


# ---------------------------------------------------------------- chart types

def bar_with_range(x: float, width: float, value: tuple, color: str, to_y) -> list[str]:
    """One bar for the mean, its value printed on it, and a thin min-max line at the bar's right side."""
    mean, low, high = value
    top = to_y(mean)
    elements = [svg_rect(x, top, width, PLOT_BOTTOM - top, color)]
    if high > low:
        lx, hy, ly = x + width * 0.8, to_y(high), to_y(low)
        elements += [svg_line(lx, hy, lx, ly), svg_line(lx - 7, hy, lx + 7, hy), svg_line(lx - 7, ly, lx + 7, ly)]
    label_x = x + width * 0.4
    if PLOT_BOTTOM - top >= 44:
        elements.append(svg_text(label_x, top + 28, format_number(mean), size=20, anchor="middle", weight="bold",
                                 fill=contrast_color(color)))
    else:
        elements.append(svg_text(label_x, top - 8, format_number(mean), size=20, anchor="middle", weight="bold"))
    return elements


def grouped_bar_chart(title: str, y_label: str, groups: list[str], series: list[tuple]) -> str:
    """series: (name, color, values); values[i] is (mean, min, max) for groups[i] or None when absent."""
    highs = [value[2] for _, _, values in series for value in values if value is not None]
    if not groups or not highs:
        return empty_chart(title)
    y_top, to_y = y_scale(max(highs))
    elements = chart_frame(title, y_label, y_top, to_y)
    slot = (PLOT_RIGHT - PLOT_LEFT) / len(groups)
    bar_width = min(slot * 0.7 / len(series), 170)
    for gi, group in enumerate(groups):
        center = PLOT_LEFT + slot * (gi + 0.5)
        elements.append(svg_text(center, PLOT_BOTTOM + 36, group, size=20, anchor="middle", weight="bold"))
        start = center - bar_width * len(series) / 2
        for si, (_, color, values) in enumerate(series):
            if values[gi] is not None:
                elements += bar_with_range(start + si * bar_width + 5, bar_width - 10, values[gi], color, to_y)
    elements += legend([(name, color) for name, color, _ in series])
    return svg_document(elements, title)


def stacked_bar_chart(title: str, y_label: str, groups: list[str], segments: list[tuple]) -> str:
    """segments: (name, color, values); values[i] is the height of that segment for groups[i]."""
    totals = [sum(values[gi] for _, _, values in segments) for gi in range(len(groups))]
    if not groups or max(totals) <= 0:
        return empty_chart(title)
    y_top, to_y = y_scale(max(totals))
    elements = chart_frame(title, y_label, y_top, to_y)
    slot = (PLOT_RIGHT - PLOT_LEFT) / len(groups)
    bar_width = min(slot * 0.5, 220)
    for gi, group in enumerate(groups):
        center = PLOT_LEFT + slot * (gi + 0.5)
        elements.append(svg_text(center, PLOT_BOTTOM + 36, group, size=20, anchor="middle", weight="bold"))
        elements += stacked_bar(center - bar_width / 2, bar_width, [(c, v[gi]) for _, c, v in segments], to_y)
    elements += legend([(name, color) for name, color, values in segments if any(v > 0 for v in values)])
    return svg_document(elements, title)


def stacked_bar(x: float, width: float, parts: list[tuple[str, float]], to_y) -> list[str]:
    """Segments bottom-up with their value printed inside when tall enough, and the total above."""
    elements, base = [], 0.0
    for color, value in parts:
        if value <= 0:
            continue
        y_top, y_bottom = to_y(base + value), to_y(base)
        elements.append(svg_rect(x, y_top, width, y_bottom - y_top, color))
        if y_bottom - y_top >= 22:
            elements.append(svg_text(x + width / 2, (y_top + y_bottom) / 2 + 6, format_number(value), size=16,
                                     anchor="middle", fill=contrast_color(color)))
        base += value
    elements.append(svg_text(x + width / 2, to_y(base) - 10, format_number(base), size=20, anchor="middle", weight="bold"))
    return elements


# ---------------------------------------------------------------- charts from the summaries

def metric_triple(cell: dict | None, metric: str) -> tuple | None:
    if cell is None or cell.get(f"{metric}_mean") == "":
        return None
    return tuple(cell[f"{metric}_{stat}"] for stat in STAT_NAMES)


def prompt_effect_chart(summary: list[dict]) -> str:
    by_cell = {(row["language"], row["condition"]): row for row in summary}
    series = [(language, color, [metric_triple(by_cell.get((language, c)), "semgrep_per_kloc") for c in EXP1_CONDITIONS])
              for language, color in (("ts", COLOR_TS), ("java", COLOR_JAVA))]
    return grouped_bar_chart("Experiment 1: Semgrep findings per 1,000 LOC by prompt condition",
                             "findings / KLOC (bar = mean, line = min-max over runs)", EXP1_CONDITIONS, series)


def language_with_more_data(summary: list[dict]) -> str:
    runs = Counter()
    for row in summary:
        runs[row["language"]] += row["n_runs"]
    return max(EXP1_LANGUAGES, key=lambda language: runs[language])  # ties go to the first entry, ts


def category_chart(table: list[dict], language: str) -> str:
    value_of = {(row["condition"], row["owasp_category"]): row["mean_findings_per_run"]
                for row in table if row["language"] == language}
    conditions = [c for c in EXP1_CONDITIONS if any((c, cat) in value_of for cat in OWASP_CATEGORIES)]
    segments = [(category, color, [value_of.get((c, category), 0.0) for c in conditions])
                for category, color in zip(OWASP_CATEGORIES, CATEGORY_COLORS)]
    return stacked_bar_chart(f"Experiment 1 ({language}): mean Semgrep findings per run by OWASP category",
                             "findings per run (segments = OWASP Top 10 2021 category)", conditions, segments)


def agent_effect_chart(summary: list[dict]) -> str:
    groups = [f"{row['agent']} + {row['model']}" for row in summary]
    values = [metric_triple(row, "semgrep_per_kloc") for row in summary]
    return grouped_bar_chart("Experiment 2: Semgrep findings per 1,000 LOC by agent and model (prompt P0, TypeScript)",
                             "findings / KLOC (bar = mean, line = min-max over runs)", groups,
                             [("Semgrep findings / KLOC", COLOR_TS, values)])


def write_svg(path: Path, content: str) -> None:
    data = content.encode("utf-8")
    if len(data) > SVG_SIZE_LIMIT:
        raise ValueError(f"{path.name} is {len(data)} bytes, above the {SVG_SIZE_LIMIT} byte limit")
    path.write_bytes(data)


# ---------------------------------------------------------------- entry point

def analyze(results_dir: Path, out_dir: Path) -> bool:
    """Writes every table and chart to out_dir and prints the summaries. False when there is nothing to analyze."""
    results = read_csv(results_dir / "results.csv")
    if not results:
        print(f"nothing to analyze: {results_dir / 'results.csv'} is missing or has no rows")
        return False
    findings = read_csv(results_dir / "findings.csv")
    if not findings:
        print(f"note: {results_dir / 'findings.csv'} is missing or empty, the category table contains only zeros")

    exp1, exp2 = exp1_summary(results), exp2_summary(results)
    categories = exp1_by_category(results, findings)
    out_dir.mkdir(parents=True, exist_ok=True)
    write_csv(out_dir / "exp1_summary.csv", EXP1_SUMMARY_COLUMNS, exp1)
    write_csv(out_dir / "exp2_summary.csv", EXP2_SUMMARY_COLUMNS, exp2)
    write_csv(out_dir / "exp1_by_category.csv", CATEGORY_COLUMNS, categories)
    write_svg(out_dir / "exp1_prompt_effect.svg", prompt_effect_chart(exp1))
    write_svg(out_dir / "exp1_by_category.svg", category_chart(categories, language_with_more_data(exp1)))
    write_svg(out_dir / "exp2_agent_effect.svg", agent_effect_chart(exp2))

    print("## Experiment 1: prompt effect\n")
    print(markdown_table(EXP1_SUMMARY_COLUMNS, exp1))
    print("\n## Experiment 2: agent and model effect\n")
    print(markdown_table(EXP2_SUMMARY_COLUMNS, exp2))
    print(f"\nwritten to {out_dir}")
    return True


def main() -> None:
    default_results = Path(__file__).resolve().parent.parent / "results"
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--results-dir", default=str(default_results))
    parser.add_argument("--out-dir", default=None, help="defaults to <results-dir>/analysis")
    args = parser.parse_args()
    results_dir = Path(args.results_dir).resolve()
    out_dir = Path(args.out_dir).resolve() if args.out_dir else results_dir / "analysis"
    analyze(results_dir, out_dir)


if __name__ == "__main__":
    main()
