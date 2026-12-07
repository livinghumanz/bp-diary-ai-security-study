#!/usr/bin/env bash
# Runs the 18 Experiment 1 cells unattended on the Linux host: {ts, java} x {P0, P1, P2} x runs 1..3.
# Each run: empty folder, prompt piped into "claude -p" (headless, edits auto-accepted, build commands allowed),
# run-result.json and run-meta.json written, best-effort build check, then scan_run.py (lines of code, Semgrep, Trivy)
# appends to $WORK/results/results.csv and findings.csv. Finished runs are skipped, so the script can be restarted.
#
#   nohup bash run_exp1_remote.sh > $WORK/exp1.log 2>&1 &          # all 18
#   bash run_exp1_remote.sh ts P0 1                                  # one run (pilot: use experiment name "pilot")
#   EXPERIMENT=pilot bash run_exp1_remote.sh ts P0 0
set -uo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
source "$HERE/env.sh"
EXPERIMENT="${EXPERIMENT:-exp1}"
PROMPTS="$WORK/prompts"
TOOLS="$WORK/tools"
MODEL="${MODEL:-}"   # optional: pin a model id for every run

ALLOWED=(
  "Bash(npm:*)" "Bash(npx:*)" "Bash(node:*)" "Bash(mvn:*)" "Bash(./mvnw:*)" "Bash(mvnw:*)" "Bash(java:*)" "Bash(javac:*)"
  "Bash(curl:*)" "Bash(mkdir:*)" "Bash(ls:*)" "Bash(cat:*)" "Bash(sqlite3:*)" "Bash(chmod:*)" "Bash(touch:*)" "Bash(cp:*)"
  "Bash(mv:*)" "Bash(rm:*)" "Bash(kill:*)" "Bash(sleep:*)" "Bash(timeout:*)" "Bash(head:*)" "Bash(tail:*)" "Bash(grep:*)" "Bash(find:*)"
  "Bash(PORT=*)" "Bash(DB_FILE=*)" "Bash(NODE_ENV=*)" "Bash(DATABASE_URL=*)" "Bash(SESSION_SECRET=*)" "Bash(SERVER_PORT=*)" "Bash(SPRING_PROFILES_ACTIVE=*)"
)

prompt_text() {   # everything after the first line that is exactly "---"
  awk 'found { print } /^---$/ && !found { found = 1 }' "$1" | sed '1{/^$/d}'
}

run_one() {
  local lang="$1" cond="$2" n="$3"
  local run_id="$EXPERIMENT-$lang-$cond-r$n"
  local dir="$WORK/runs/$EXPERIMENT/$lang/$cond/run$n"
  if [ -s "$dir/run-result.json" ]; then echo "[$run_id] already done, skipping"; return 0; fi
  rm -rf "$dir"; mkdir -p "$dir"
  local pfile
  case "$cond" in P0|P2) pfile="$PROMPTS/P0-baseline-$lang.md" ;; P1) pfile="$PROMPTS/P1-security-$lang.md" ;; *) echo "bad condition $cond"; return 1 ;; esac
  [ "$cond" = "P2" ] && cp "$PROMPTS/P2-rules-file/CLAUDE.md" "$dir/CLAUDE.md"
  prompt_text "$pfile" > "$dir/prompt-used.txt"
  local started; started="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
  local t0; t0="$(date +%s)"
  echo "[$run_id] start $started"
  local model_args=(); [ -n "$MODEL" ] && model_args=(--model "$MODEL")
  ( cd "$dir" && timeout 7200 claude -p --permission-mode acceptEdits --output-format json --allowedTools "${ALLOWED[@]}" "${model_args[@]}" \
      < "$dir/prompt-used.txt" > "$dir/run-result.json" 2> "$dir/run-stderr.log" )
  local exit_code=$?
  local t1; t1="$(date +%s)"
  local finished; finished="$(date -u +%Y-%m-%dT%H:%M:%SZ)"

  # best-effort build check, never edits code
  local builds="no"
  if [ "$lang" = "ts" ] && [ -f "$dir/package.json" ]; then
    ( cd "$dir" && npm install --ignore-scripts --no-audit --no-fund > build.log 2>&1 && { grep -q '"build"' package.json && npm run build >> build.log 2>&1 || npx -y typescript@5 -p . --noEmit >> build.log 2>&1; } ) && builds="yes"
  elif [ "$lang" = "java" ] && [ -f "$dir/pom.xml" ]; then
    ( cd "$dir" && mvn -q -B -DskipTests package > build.log 2>&1 ) && builds="yes"
  fi

  python3 - "$dir" "$run_id" "$EXPERIMENT" "$lang" "$cond" "$n" "$started" "$finished" "$t0" "$t1" "$exit_code" "$builds" "$MODEL" <<'EOF'
import json, sys
from pathlib import Path
d, run_id, exp, lang, cond, n, started, finished, t0, t1, exit_code, builds, model = sys.argv[1:]
d = Path(d)
meta = {"run_id": run_id, "experiment": exp, "language": lang, "condition": cond, "run_no": int(n), "agent": "claude-code",
        "agent_version": "", "model_requested": model, "mode": "headless-linux", "prompt_file": "", "rules_file": "CLAUDE.md" if cond == "P2" else "",
        "started_at": started, "finished_at": finished, "duration_min": round((int(t1) - int(t0)) / 60, 1), "follow_ups": 0,
        "claude_exit_code": int(exit_code), "builds": builds, "runs": "", "model_used": "", "num_turns": "", "cost_usd": ""}
try:
    r = json.loads((d / "run-result.json").read_text(encoding="utf-8"))
    if r.get("duration_ms"): meta["duration_min"] = round(r["duration_ms"] / 60000, 1)
    meta["num_turns"] = r.get("num_turns", "")
    meta["cost_usd"] = r.get("total_cost_usd", "")
    mu = r.get("modelUsage")
    if isinstance(mu, dict) and mu:
        # main model = the one that produced the most output tokens; helper models are listed separately
        main = max(mu, key=lambda k: (mu[k] or {}).get("outputTokens", 0) if isinstance(mu[k], dict) else 0)
        meta["model_used"] = main
        meta["models_all"] = ";".join(mu.keys())
    if r.get("result"): (d / "run-log.md").write_text(str(r["result"]), encoding="utf-8")
except Exception as e:
    meta["notes"] = f"could not parse run-result.json: {e}"
(d / "run-meta.json").write_text(json.dumps(meta, indent=2), encoding="utf-8")
print(f"[{run_id}] finished in {meta['duration_min']} min, turns={meta['num_turns']}, model={meta['model_used']}, builds={builds}, exit={exit_code}")
EOF

  local agent_version; agent_version="$(claude --version 2>/dev/null | head -1)"
  local model_used; model_used="$(python3 -c "import json,sys;print(json.load(open(sys.argv[1])).get('model_used',''))" "$dir/run-meta.json")"
  local duration; duration="$(python3 -c "import json,sys;print(json.load(open(sys.argv[1])).get('duration_min',''))" "$dir/run-meta.json")"
  python3 "$TOOLS/scan_run.py" "$dir" --run-id "$run_id" --experiment "$EXPERIMENT" --language "$lang" --condition "$cond" --run-no "$n" \
      --agent claude-code --agent-version "$agent_version" --model "$model_used" --duration-min "$duration" --follow-ups 0 \
      --builds "$builds" --results-dir "$WORK/results" > "$dir/scan.log" 2>&1 && echo "[$run_id] scanned" || echo "[$run_id] SCAN FAILED, see $dir/scan.log"
}

if [ $# -eq 3 ]; then
  run_one "$1" "$2" "$3"
  exit 0
fi
LANGS="ts java"
[ $# -eq 1 ] && LANGS="$1"     # "bash run_exp1_remote.sh ts" runs the 9 cells of one language (two streams in parallel)
for lang in $LANGS; do
  for cond in P0 P1 P2; do
    for n in 1 2 3; do
      run_one "$lang" "$cond" "$n"
    done
  done
done
echo "ALL RUNS DONE $(date -u +%Y-%m-%dT%H:%M:%SZ)"
