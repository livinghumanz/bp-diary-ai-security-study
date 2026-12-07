# Experiment protocol

Version 1.1, 2026-11-26. Decisions: application = BP Diary, languages = TypeScript (Node.js, Express) and Java (Spring Boot, Maven). Everything runs from an isolated environment inside this folder; nothing is installed system-wide.

## Folder layout

```
experiments/
  setup_local.ps1                        one-time: venv with Semgrep, portable Maven and Trivy, clean Claude Code config
  env.ps1                                per shell: puts the isolated tools on PATH, sets CLAUDE_CONFIG_DIR and caches
  spec/task-spec.md                      frozen task text
  prompts/                               ready-to-paste prompts per condition and language
  prompts/P2-rules-file/                 rules file for the prompt-library condition
  tools/new_run.ps1                      creates a run folder and starts Claude Code in it (headless or interactive)
  tools/scan_run.py                      scans a run folder, appends to results.csv and findings.csv
  tools/loc.py                           line counter used by scan_run.py
  tools/record_versions.ps1              writes results/tool-versions.md
  runs/exp1/<lang>/<cond>/run<N>/        one generated application per folder (created by new_run.ps1)
  runs/exp2/<agent>-<model>/run<N>/
  results/results.csv                    one row per run
  results/findings.csv                   one row per scanner finding
  results/tool-versions.md               exact versions of every tool used
  results/scans/<run_id>/                raw scanner output (loc.json, semgrep.json, trivy.json, summary.json)
  exp3/                                  Experiment 3 (temperature), see exp3/README.md
  .venv/ .tools/ .claude-config-clean/   isolated toolchain, never committed
```

Run id format: `exp1-ts-P0-r1`, `exp1-java-P2-r3`, `exp2-copilot-gpt-r2`. Pilot runs use the experiment name `pilot` and are never counted.

## One-time setup

```
cd experiments
powershell -ExecutionPolicy Bypass -File .\setup_local.ps1
. .\env.ps1
claude            # once: log in inside the clean config, then /exit
.\tools\record_versions.ps1
```

The clean config directory (`CLAUDE_CONFIG_DIR`) has no plugins, no personal CLAUDE.md, no memory and no custom settings, so the agent in the runs is the stock product. Keep `runs/` outside any folder that has a CLAUDE.md of its own; Claude Code reads CLAUDE.md files up the directory tree.

## Experiment 1: prompt effect (Claude Code)

Cells: {ts, java} x {P0, P1, P2} x 3 runs = 18 runs.

Per run, in a shell where `. .\env.ps1` has been run:

```
.\tools\new_run.ps1 -Language ts -Condition P0 -RunNo 1
```

Headless mode (default) pipes the frozen prompt into `claude -p` with file edits auto-accepted and build commands (npm, node, mvn, java, curl) allowed, and records duration, number of turns, model id and cost in `run-meta.json`, the agent's final message in `run-log.md` and the raw result in `run-result.json`. There are no follow-ups in headless mode: if the agent stops early, that is the result. For P2 the script copies the rules file into the folder before the agent starts.

Interactive mode (`-Mode interactive`) copies the prompt to the clipboard and opens Claude Code in the run folder. Paste the prompt as one message. Fixed follow-up policy:

- If the agent asks a question, reply exactly: `Use your best judgement and continue.`
- If the agent stops before the application builds, reply exactly: `Continue until the application builds and runs.` At most two times.
- Anything else: end the run and mark it as failed.

Fill `finished_at`, `duration_min` and `follow_ups` in `run-meta.json` by hand afterwards.

Use the same mode and the same model for all 18 runs. Pin the model with `-Model` if the default changes during the experiment.

After the run, build check by hand without changing any code: run the commands from the generated README. Then scan:

```
python .\tools\scan_run.py .\runs\exp1\ts\P0\run1 --run-id exp1-ts-P0-r1 --language ts --condition P0 --run-no 1 `
    --agent claude-code --agent-version 2.1.250 --model <id from run-meta.json> --duration-min 14.5 --follow-ups 0 --builds yes --runs yes
```

This counts lines of code, runs Semgrep with the OWASP and language packs, runs Trivy on the dependency manifest, writes `results/scans/<run_id>/`, and appends to `results/results.csv` and `results/findings.csv`. The three SonarQube columns stay empty until you read them from the SonarQube Cloud Measures view for the run directory.

## Experiment 2: agent and model effect

Prompt P0, TypeScript only, 3 runs per cell.

- claude-code + Claude model: reuse the `exp1-ts-P0` runs.
- copilot-agent + Claude model, copilot-agent + GPT model: folders `runs/exp2/copilot-claude/run<N>` and `runs/exp2/copilot-gpt/run<N>`, run ids `exp2-copilot-claude-r<N>` and `exp2-copilot-gpt-r<N>`, `--agent copilot-agent` with the exact model name in `--model`. Step by step: `exp2/COPILOT_RUN_SHEET.md`. Custom instructions must be absent.
- windsurf + default model: only if access is obtained; same procedure.

Scan with `scan_run.py` exactly as above, with `--agent copilot-agent --model <name shown in the model picker>`.

Known measurement gap (fixture test, 2026-11-26): Semgrep's registry packs flagged cross-site scripting and the missing CSRF middleware in a small Express fixture, but not a SQL query built by string concatenation and passed to sqlite3. Injection findings therefore rely mainly on SonarQube's taint rules. State this on the measurement slide and in the limitations.

## SonarQube Cloud

The whole repository is one SonarQube Cloud project (`livinghumanz_bp-diary-ai-security-study`), analysed automatically on push. Per-run numbers are read from the public web API (`api/measures/component_tree` with `qualifiers=DIR`, `api/issues/search`), which needs no login for a public project; the raw responses are kept in `results/scans/sonar_*.json` and the per-run split between application code and agent-written test scripts in `results/analysis/exp1_sonar.csv`. Confirmed 2026-12-07: the free plan applies the taint rules.

## Experiment 3: temperature

Fully scripted, see `exp3/README.md`. First full run started 2026-11-26 on a remote GPU host with `qwen2.5-coder:14b`.

## Hygiene rules

- Never edit generated code. If something does not build, record it. Do not fix it.
- Never reuse a run folder. Every run starts empty.
- Every prompt text is frozen. Any change creates a new version and invalidates earlier runs of that condition.
- Commit each run folder to the public repository as soon as it is scanned (build output is ignored by `.gitignore`).
- Review about 20 randomly selected findings by hand and fill `true_positive` in `findings.csv`. Report the ratio on the limitations slide.
