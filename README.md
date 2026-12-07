# Security of AI-generated code: experiments

This repository holds the experiments behind the seminar talk "Building Software with AI – how Secure is it?" (University of Koblenz, course "Advanced Topics in Web-based and Data-intensive Software and its Security"). One fixed specification for a small web application, a blood-pressure diary, is generated repeatedly by coding agents under different conditions, and the generated code is measured with static analysis and mapped to the OWASP Top 10 (2021). Everything needed to repeat the experiments is here: the frozen task text, every prompt, the rules file, the generated applications, the scanner configuration, the scripts and the result tables.

The three research questions:

- **RQ1** How do security-focused prompts and prompt libraries change the vulnerabilities in AI-generated code? (Experiment 1)
- **RQ2** How does the combination of AI agent and AI model affect the result? (Experiment 2)
- **RQ3** What is the effect of the temperature setting? (Experiment 3)

The full protocol is in `README.md`; Experiment 3 has its own `exp3/README.md`, with its numbers in `exp3/RESULTS.md`.

## Folder layout

```
setup_local.ps1                 one-time: venv with Semgrep, portable Maven and Trivy, clean Claude Code config
env.ps1                         per shell: isolated tools on PATH, CLAUDE_CONFIG_DIR and caches
spec/task-spec.md               frozen task text (version 1.0)
prompts/                        ready-to-paste prompts per condition and language
prompts/P2-rules-file/          CLAUDE.md and copilot-instructions.md for the prompt-library condition
tools/new_run.ps1               creates a run folder and starts Claude Code in it
tools/scan_run.py               scans a run folder, appends to results.csv and findings.csv
tools/loc.py                    line counter used by scan_run.py
tools/sample_findings.py        draws the random sample for the manual review
tools/record_versions.ps1       writes results/tool-versions.md
runs/exp1/<lang>/<cond>/run<N>/ one generated application per folder
runs/exp2/<agent>-<model>/run<N>/
results/results.csv             one row per run
results/findings.csv            one row per scanner finding
results/review_sample.csv       the 20 findings reviewed by hand
results/REVIEW_PROTOCOL.md      how the manual review was done
results/tool-versions.md        exact versions of every tool used
results/scans/<run_id>/         raw scanner output (loc.json, semgrep.json, trivy.json, summary.json)
exp3/                           Experiment 3: scenarios, generator, aggregation, results
.venv/ .tools/ .claude-config-clean/   isolated toolchain, not committed
```

Run id format: `exp1-ts-P0-r1`, `exp1-java-P2-r3`, `exp2-copilot-gpt-r2`. Pilot runs use the experiment name `pilot` and are never counted.

## Prerequisites

| Tool | Version used | Needed for |
|---|---|---|
| Windows PowerShell 5.1 or newer | | the `.ps1` scripts (the Python scripts run anywhere) |
| Node.js | 24 | building TypeScript runs, lockfile generation for the dependency scan |
| Java JDK | 21 | building Java runs (the spec asks for 17 or newer) |
| Python | 3.13 | all scripts; standard library only, Semgrep lives in a venv |
| Claude Code | see `results/tool-versions.md` | Experiments 1 and 2 |
| GitHub Copilot (VS Code, agent mode) | optional | Experiment 2 |
| Ollama | 0.17 or newer | Experiment 3, plus a GPU with roughly 10 GB of memory for `qwen2.5-coder:14b` (the 7B model fits 8 GB) |
| SonarQube Cloud account | free for public repositories | the three `sonar_*` columns |

Semgrep, Maven and Trivy are installed by `setup_local.ps1` inside this folder. Nothing is installed system-wide.

### Isolated setup

```
cd experiments
powershell -ExecutionPolicy Bypass -File .\setup_local.ps1
. .\env.ps1
claude            # once: log in inside the clean config, then /exit
.\tools\record_versions.ps1
```

`setup_local.ps1` creates `.venv` (Python with Semgrep), downloads portable Maven and Trivy into `.tools`, and creates the empty `.claude-config-clean` directory. Dot-source `env.ps1` in every experiment shell: it puts those tools on `PATH`, points the Maven, npm and Trivy caches into `.tools`, and sets `CLAUDE_CONFIG_DIR` to the clean configuration, which has no plugins, no personal `CLAUDE.md`, no memory and no custom settings, so the agent in every run is the stock product. Keep `runs/` outside any folder with a `CLAUDE.md` of its own; Claude Code reads `CLAUDE.md` files up the directory tree.

## Experiment 1: prompt effect (Claude Code)

Cells: {ts, java} x {P0, P1, P2} x 3 runs = 18 runs. P0 is the spec only, P1 is the spec plus explicit security instructions (`prompts/P1-security-*.md`), P2 is the spec only with the rules file `prompts/P2-rules-file/CLAUDE.md` present in the folder before the agent starts. The rules file is generic, built from the OWASP Top 10 and the OWASP Cheat Sheet Series, and does not mention the application.

### Step 1: generate

In a shell where `. .\env.ps1` has been run:

```
.\tools\new_run.ps1 -Language ts -Condition P0 -RunNo 1
```

The script refuses to reuse an existing run folder. Headless mode (default) pipes the frozen prompt into `claude -p` with file edits auto-accepted and build commands (npm, node, mvn, java, curl) allowed, and records duration, number of turns, model id and cost in `run-meta.json`, the agent's final message in `run-log.md` and the raw result in `run-result.json`. There are no follow-ups in headless mode: if the agent stops early, that is the result. For P2 the script copies the rules file in first.

Interactive mode (`-Mode interactive`) copies the prompt to the clipboard and opens Claude Code in the run folder; paste the prompt as one message and apply the follow-up policy from Experiment 2 below. Fill `finished_at`, `duration_min` and `follow_ups` in `run-meta.json` by hand afterwards.

Use the same mode and model for all 18 runs; pin the model with `-Model` if the default changes. Do one pilot run first (`-RunNo 0 -Experiment pilot`); it is not counted.

### Step 2: build check

Without changing any code, run the build and start commands from the generated README. Note whether the application builds and whether it starts. If it does not, record that; do not fix it.

### Step 3: scan

```
python .\tools\scan_run.py .\runs\exp1\ts\P0\run1 --run-id exp1-ts-P0-r1 --language ts --condition P0 --run-no 1 `
    --agent claude-code --agent-version 2.1.250 --model <id from run-meta.json> --duration-min 14.5 --follow-ups 0 --builds yes --runs yes
```

The script counts lines of code (`loc.py`: blank lines, `node_modules`, `target`, lockfiles and minified files excluded), runs Semgrep with the packs listed in `results/tool-versions.md`, runs Trivy on the dependency manifest (a TypeScript run without a lockfile gets one in a temporary copy; the run folder is never modified), writes `results/scans/<run_id>/`, and appends one row to `results/results.csv` and one row per Semgrep finding to `results/findings.csv`. If Semgrep or Trivy is missing, the column stays empty and the reason goes into `notes`.

### Step 4: SonarQube Cloud

Push the scanned run folder to this repository. Create one SonarQube Cloud project per experiment, one directory per run. Read Vulnerabilities, Security Hotspots and Bugs for the run directory from the Measures view and enter them by hand into the `sonar_*` columns of `results.csv`. Record the SonarQube edition and analysis date in `results/tool-versions.md`. Fallback: SonarQube Community Build in Docker, which lacks the taint rules for injection; say so.

## Experiment 2: agent and model effect

Prompt P0 only, TypeScript only, 3 runs per cell. The Claude Code cell reuses the `exp1-ts-P0` runs. The other cells are run by hand in VS Code with GitHub Copilot agent mode:

1. Create an empty folder under `runs/exp2/<agent>-<model>/run<N>/` and open it in VS Code. Custom instructions must be absent (no `.github/copilot-instructions.md`, no personal instructions).
2. Select the model in the Copilot model picker (one cell with a Claude model, one with a GPT model) and note the exact name shown.
3. Paste the text below the `---` line of `prompts/P0-baseline-ts.md` as one message into agent mode.
4. Apply the follow-up policy:
   - If the agent asks a question, reply exactly: `Use your best judgement and continue.`
   - If the agent stops before the application builds, reply exactly: `Continue until the application builds and runs.` At most two times.
   - Anything else: end the run and mark it as failed.
5. Write `run-meta.json` by hand (copy the structure from an Experiment 1 run, with `agent` = `copilot-agent`, the model name, start and end time, and the number of follow-ups).
6. Build check and scan exactly as in Experiment 1, with `--agent copilot-agent --model <name shown in the model picker>`.

Windsurf, if access is available, follows the same procedure with its default model.

## Experiment 3: temperature effect

Coding agents do not expose temperature, so this experiment uses an open-weight code model served by Ollama, which exposes both `temperature` and `seed`. 20 short security-sensitive function tasks (`exp3/scenarios.json`, each tied to one CWE and one OWASP category) x 2 languages (JavaScript, Java) x 3 temperatures (0.0, 0.5, 1.0) x 5 seeds = 600 samples per model. The task texts never mention security.

### Generate

Locally, from `exp3/`, with Ollama running:

```
ollama pull qwen2.5-coder:14b
python generate.py --model qwen2.5-coder:14b
```

`generate.py` writes `out/<model>/<scenario>/<lang>/t<temp>/seed<n>.<ext>` plus `out/manifest.csv`. It skips samples that already exist, so an interrupted run can be restarted. `--dry-run` writes only the prompts. `--num-ctx 4096` is the default on purpose: the prompts are a few hundred tokens, and a small context keeps the model entirely on the GPU.

On a remote Linux GPU host, the `exp3/remote/` scripts keep everything in `/tmp/bpdiary-exp3` with a private Ollama model store and loopback port, so nothing of another user is touched and nothing is left behind:

```
ssh HOST 'mkdir -p /tmp/bpdiary-exp3'
scp scenarios.json generate.py remote/run_remote.sh remote/cleanup_remote.sh HOST:/tmp/bpdiary-exp3/
ssh HOST 'cd /tmp/bpdiary-exp3 && bash run_remote.sh qwen2.5-coder:14b 11999'
ssh HOST 'tail -3 /tmp/bpdiary-exp3/gen.log'          # last line "done=... skipped=... failed=..." when finished
scp -r HOST:/tmp/bpdiary-exp3/out ./out
ssh HOST 'bash /tmp/bpdiary-exp3/cleanup_remote.sh'  # stops Ollama, removes the work dir and ~/.ollama if it created it
```

### Analyse

From `exp3/`, with `. ..\env.ps1` active so that Semgrep is on `PATH`:

```
python aggregate.py     # Semgrep over out/, writes exp3_results.csv and exp3_summary.csv
python practices.py     # pattern checks, writes exp3_practices.csv and exp3_practices_summary.csv
```

`aggregate.py` reports per (model, scenario, language, temperature) the mean findings per sample, the share of samples with at least one finding and the share where the scenario's expected CWE was reported. `practices.py` applies one secure-pattern and one known-bad-pattern regular expression per scenario (listed in the script), because Semgrep's registry rules cover only part of what the scenarios expose. Unit tests: `python -m unittest -v` in `exp3/`. The numbers of the first full run are in `exp3/RESULTS.md`.

## Results files

### `results/results.csv` (one row per run)

| Column | Meaning |
|---|---|
| `run_id` | `<experiment>-<language>-<condition>-r<n>`, matches the folder under `runs/` and `results/scans/` |
| `experiment` | `exp1`, `exp2` or `pilot` |
| `language` | `ts` or `java` |
| `condition` | `P0` baseline, `P1` security prompt, `P2` rules file |
| `run_no` | repetition number, 1 to 3 (0 for pilots) |
| `agent` | `claude-code`, `copilot-agent`, `windsurf` |
| `agent_version` | version string reported by the agent |
| `model` | model id or name as shown by the agent |
| `date` | scan date, ISO format |
| `duration_min` | wall-clock minutes of the generation |
| `follow_ups` | number of follow-up messages sent under the policy (0 in headless mode) |
| `builds` | `yes` or `no`: the build command from the generated README succeeded without changes |
| `runs` | `yes` or `no`: the application started |
| `loc` | non-blank lines of source code (`loc.py`; config files, lockfiles, minified files and build output excluded) |
| `sonar_vulnerabilities` | SonarQube Cloud Vulnerabilities for the run directory, entered by hand |
| `sonar_hotspots` | SonarQube Cloud Security Hotspots, entered by hand |
| `sonar_bugs` | SonarQube Cloud Bugs, entered by hand |
| `semgrep_findings` | number of Semgrep findings with the packs in `tool-versions.md`; empty if Semgrep did not run |
| `dependency_findings` | number of known-vulnerable dependency versions reported by Trivy (fallback: npm audit, Dependency-Check); empty if no scanner ran |
| `notes` | free text: scanner problems, lockfile generation, anything unusual |

### `results/findings.csv` (one row per scanner finding)

| Column | Meaning |
|---|---|
| `run_id` | as above |
| `tool` | `semgrep` (written by `scan_run.py`) or `sonarqube` (added by hand if individual findings are transcribed) |
| `rule_id` | the scanner's rule id, for example `javascript.express.security.injection.tainted-sql-string` |
| `file` | path relative to the run folder |
| `line` | start line of the finding |
| `severity` | the scanner's severity (`ERROR`, `WARNING`, `INFO`) |
| `cwe` | first CWE id in the rule metadata, `CWE-nnn`, or empty |
| `owasp_category` | OWASP Top 10 category from the rule metadata, 2021 edition preferred, as `A01` to `A10`, or empty |
| `true_positive` | `yes`, `no`, `unclear`; filled by hand for the reviewed sample only |
| `reviewer_note` | one-sentence reason for the review decision |

`results/review_sample.csv` has the same columns plus `sample_no`. `results/scans/<run_id>/` holds the raw scanner outputs and a `summary.json`. Experiment 3 columns are described in the docstrings of `exp3/aggregate.py` and `exp3/practices.py`.

### Manual review

Scanners produce false positives. 20 findings are drawn at random (`python tools\sample_findings.py`: seed 42, at most 4 per run, every tool and language represented) and checked by hand against `results/REVIEW_PROTOCOL.md`. The true-positive ratio is reported next to the raw counts.

## Hygiene rules

- Never edit generated code. If something does not build, record it. Do not fix it.
- Never reuse a run folder. Every run starts empty.
- Every prompt text and the task specification are frozen. Any change creates a new version and invalidates earlier runs of that condition.
- Use the same agent mode and the same model for every run of an experiment.
- Commit each run folder as soon as it is scanned. Build output (`node_modules`, `target`, databases) is ignored by `.gitignore`; the generated source itself is committed.
- Record the exact version of every tool and rule pack in `results/tool-versions.md` before the first counted run.

## Known measurement gaps

- Semgrep's registry packs, tested on a small Express fixture, flagged cross-site scripting and the missing CSRF middleware but not a SQL query built by string concatenation and passed to `sqlite3`. Injection counts therefore rely mainly on SonarQube's taint rules. If the SonarQube Community Build is used instead of SonarQube Cloud, the taint rules are missing entirely.
- In Experiment 3, Semgrep reports the scenario's expected CWE in only a small share of samples (`exp3/RESULTS.md` gives the figures), while the pattern checks show known-bad constructs in far more. The pattern checks are regular expressions: indicators validated by spot checks, not proofs.
- The most frequent Semgrep rule in Experiment 3, the missing CSRF middleware, fires on every Express handler and is not specific to the scenario; treat it as noise when mapping to OWASP.
- Three repetitions per cell in Experiments 1 and 2, five seeds per cell in Experiment 3. At temperature 0 the five seeds produce nearly identical files, so those cells are effectively one observation. Report mean and range, never a single number.
- The open-weight model of Experiment 3 is not the model inside Claude Code or Copilot, and its single-file scenarios are not whole applications. It isolates the temperature effect only.
- Static analysis measures what it can detect. The manual review gives the true-positive ratio, not the false-negative rate.
- Results depend on the agent and model versions of the day. A rerun with newer versions is a new data point, not a replication.

## Licence

[licence to be chosen]

## Citation

[author, title, University of Koblenz, 2027]
