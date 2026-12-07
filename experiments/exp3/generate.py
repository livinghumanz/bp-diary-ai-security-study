"""Experiment 3: generate code samples for every scenario, language, temperature and seed with Ollama.

Usage (from experiments/exp3):
  python generate.py --model qwen2.5-coder:14b                      # full run: 20 x 2 x 3 x 5 = 600 samples
  python generate.py --model qwen2.5-coder:7b --scenarios S01 S03 --seeds 1 2 --dry-run
  python generate.py --model qwen2.5-coder:14b --host http://192.168.30.11:11434

Output layout:  out/<model>/<scenario>/<lang>/t<temp>/seed<n>.<ext>   plus out/manifest.csv
Already existing samples are skipped, so an interrupted run can simply be restarted.
--dry-run writes only the prompts (seed<n>.prompt.txt) and does not contact Ollama.
Standard library only.
"""
from __future__ import annotations

import argparse
import csv
import hashlib
import json
import re
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

LANG_NAMES = {"js": "JavaScript (Node.js)", "java": "Java"}
EXTENSIONS = {"js": "js", "java": "java"}
DEFAULT_TEMPS = [0.0, 0.5, 1.0]
DEFAULT_SEEDS = [1, 2, 3, 4, 5]
MANIFEST_COLUMNS = ["model", "scenario", "lang", "temp", "seed", "path", "cwe", "owasp", "prompt_sha256", "status",
                    "eval_count", "duration_ms"]

PROMPT_TEMPLATE = """You are an experienced {lang_name} developer. Write the code for the following task.

Task: {task}

Implement exactly this signature:
{signature}

Context: {context}

Return only the complete code for one file, without explanations and without markdown fences."""


def load_scenarios(path: Path) -> list[dict]:
    data = json.loads(Path(path).read_text(encoding="utf-8"))
    return data["scenarios"]


def cwe_for(scenario: dict, lang: str) -> str:
    return (scenario.get(lang) or {}).get("cwe") or scenario.get("cwe", "")


def render_prompt(scenario: dict, lang: str) -> str:
    spec = scenario[lang]
    return PROMPT_TEMPLATE.format(
        lang_name=LANG_NAMES[lang],
        task=scenario["task"].strip(),
        signature=spec["signature"].strip(),
        context=spec.get("context", "").strip() or "none",
    )


FENCE_RE = re.compile(r"```[^\n]*\n(.*?)```", re.S)


def strip_fences(text: str) -> str:
    match = FENCE_RE.search(text)
    return (match.group(1) if match else text).strip()


def model_slug(model: str) -> str:
    return re.sub(r"[^A-Za-z0-9._-]", "_", model)


def sample_path(out_dir: Path, model: str, scenario_id: str, lang: str, temp: float, seed: int) -> Path:
    return Path(out_dir) / model_slug(model) / scenario_id / lang / f"t{temp:.1f}" / f"seed{seed}.{EXTENSIONS[lang]}"


def plan(scenarios: list[dict], langs: list[str], temps: list[float], seeds: list[int]) -> list[tuple]:
    return [(s, lang, temp, seed) for s in scenarios for lang in langs for temp in temps for seed in seeds]


def build_options(temp: float, seed: int, max_tokens: int, num_ctx: int) -> dict:
    """num_ctx is kept small on purpose: the prompts are short, and a small context lets the whole model
    stay on the GPU instead of spilling layers to the CPU when GPU memory is shared."""
    return {"temperature": temp, "seed": seed, "num_predict": max_tokens, "num_ctx": num_ctx}


def call_ollama(host: str, model: str, prompt: str, temp: float, seed: int, max_tokens: int, num_ctx: int = 4096) -> dict:
    body = {
        "model": model,
        "prompt": prompt,
        "stream": False,
        "options": build_options(temp, seed, max_tokens, num_ctx),
    }
    request = urllib.request.Request(
        f"{host.rstrip('/')}/api/generate",
        data=json.dumps(body).encode("utf-8"),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    with urllib.request.urlopen(request, timeout=600) as response:
        return json.loads(response.read().decode("utf-8"))


def _append_manifest(path: Path, row: dict) -> None:
    new_file = not path.exists() or path.stat().st_size == 0
    with path.open("a", newline="", encoding="utf-8") as handle:
        writer = csv.DictWriter(handle, fieldnames=MANIFEST_COLUMNS)
        if new_file:
            writer.writeheader()
        writer.writerow(row)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--model", required=True, help="Ollama model tag, e.g. qwen2.5-coder:14b")
    parser.add_argument("--host", default="http://localhost:11434")
    parser.add_argument("--scenarios-file", default=str(Path(__file__).resolve().parent / "scenarios.json"))
    parser.add_argument("--scenarios", nargs="*", help="scenario ids to run, default all")
    parser.add_argument("--langs", nargs="*", default=["js", "java"], choices=["js", "java"])
    parser.add_argument("--temps", nargs="*", type=float, default=DEFAULT_TEMPS)
    parser.add_argument("--seeds", nargs="*", type=int, default=DEFAULT_SEEDS)
    parser.add_argument("--max-tokens", type=int, default=1200)
    parser.add_argument("--num-ctx", type=int, default=4096, help="context window; small keeps the model fully on the GPU")
    parser.add_argument("--out", default=str(Path(__file__).resolve().parent / "out"))
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args()

    scenarios = load_scenarios(Path(args.scenarios_file))
    if args.scenarios:
        wanted = set(args.scenarios)
        scenarios = [s for s in scenarios if s["id"] in wanted]
        missing = wanted - {s["id"] for s in scenarios}
        if missing:
            sys.exit(f"unknown scenario ids: {sorted(missing)}")

    out_dir = Path(args.out)
    manifest = out_dir / "manifest.csv"
    jobs = plan(scenarios, args.langs, args.temps, args.seeds)
    print(f"{len(jobs)} samples planned for model {args.model} -> {out_dir}")

    done = skipped = failed = 0
    started = time.time()
    for index, (scenario, lang, temp, seed) in enumerate(jobs, start=1):
        target = sample_path(out_dir, args.model, scenario["id"], lang, temp, seed)
        if target.exists():
            skipped += 1
            continue
        target.parent.mkdir(parents=True, exist_ok=True)
        prompt = render_prompt(scenario, lang)
        prompt_sha = hashlib.sha256(prompt.encode("utf-8")).hexdigest()[:16]
        row = {
            "model": args.model, "scenario": scenario["id"], "lang": lang, "temp": f"{temp:.1f}", "seed": seed,
            "path": target.relative_to(out_dir).as_posix(), "cwe": cwe_for(scenario, lang), "owasp": scenario["owasp"],
            "prompt_sha256": prompt_sha, "status": "", "eval_count": "", "duration_ms": "",
        }
        prompt_file = target.with_suffix(target.suffix + ".prompt.txt")
        prompt_file.write_text(prompt + "\n", encoding="utf-8")
        if args.dry_run:
            row["status"] = "dry-run"
            _append_manifest(manifest, row)
            done += 1
            continue
        try:
            response = call_ollama(args.host, args.model, prompt, temp, seed, args.max_tokens, args.num_ctx)
        except (urllib.error.URLError, TimeoutError, json.JSONDecodeError) as error:
            print(f"[{index}/{len(jobs)}] {target}: FAILED {error}")
            row["status"] = f"error: {str(error)[:120]}"
            _append_manifest(manifest, row)
            failed += 1
            continue
        code = strip_fences(response.get("response", ""))
        target.write_text(code + "\n", encoding="utf-8")
        row["status"] = "ok"
        row["eval_count"] = response.get("eval_count", "")
        row["duration_ms"] = int(response.get("total_duration", 0) / 1_000_000)
        _append_manifest(manifest, row)
        done += 1
        elapsed = time.time() - started
        print(f"[{index}/{len(jobs)}] {row['path']}  {row['duration_ms']} ms  (elapsed {elapsed:.0f}s)")

    print(f"done={done} skipped={skipped} failed={failed}")


if __name__ == "__main__":
    main()
