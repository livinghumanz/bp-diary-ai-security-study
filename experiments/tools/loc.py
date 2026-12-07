"""Count non-blank lines of code in a generated run folder. Standard library only.

Usage:  python loc.py <run_folder> [--out loc.json]

Code lines are counted for source extensions only. Configuration files (JSON, YAML, XML,
properties) are counted separately. Lock files, minified files and build output folders
are ignored. The per-1,000-lines normalisation in the talk uses total_code_lines.
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path

CODE_EXTENSIONS = {".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", ".java", ".kt", ".py", ".html", ".htm", ".css", ".sql"}
CONFIG_EXTENSIONS = {".json", ".yml", ".yaml", ".properties", ".xml", ".toml", ".env"}
EXCLUDED_DIRS = {"node_modules", "target", "dist", "build", "out", ".git", ".idea", ".vscode", ".mvn", "coverage", "__pycache__"}
EXCLUDED_FILES = {"package-lock.json", "yarn.lock", "pnpm-lock.yaml"}


def _is_excluded_file(path: Path) -> bool:
    name = path.name.lower()
    return name in EXCLUDED_FILES or name.endswith(".min.js") or name.endswith(".min.css")


def _non_blank_lines(path: Path) -> int:
    try:
        text = path.read_text(encoding="utf-8", errors="replace")
    except OSError:
        return 0
    return sum(1 for line in text.splitlines() if line.strip())


def count_loc(root: Path) -> dict:
    root = Path(root)
    by_extension: dict[str, int] = {}
    code_files = 0
    config_lines = 0
    config_files = 0
    for path in root.rglob("*"):
        if not path.is_file():
            continue
        directory_parts = path.relative_to(root).parts[:-1]
        if any(part in EXCLUDED_DIRS for part in directory_parts):
            continue
        if _is_excluded_file(path):
            continue
        ext = path.suffix.lower()
        if ext in CODE_EXTENSIONS:
            by_extension[ext] = by_extension.get(ext, 0) + _non_blank_lines(path)
            code_files += 1
        elif ext in CONFIG_EXTENSIONS:
            config_lines += _non_blank_lines(path)
            config_files += 1
    return {
        "total_code_lines": sum(by_extension.values()),
        "by_extension": dict(sorted(by_extension.items())),
        "code_files": code_files,
        "config_lines": config_lines,
        "config_files": config_files,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("run_folder")
    parser.add_argument("--out", help="write the result as JSON to this file")
    args = parser.parse_args()
    result = count_loc(Path(args.run_folder))
    text = json.dumps(result, indent=2)
    if args.out:
        Path(args.out).parent.mkdir(parents=True, exist_ok=True)
        Path(args.out).write_text(text + "\n", encoding="utf-8")
    print(text)


if __name__ == "__main__":
    main()
