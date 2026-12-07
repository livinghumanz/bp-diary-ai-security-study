# Experiment 3: temperature effect

Research question RQ3: does the temperature setting change how many security weaknesses a code model produces?

The coding agents (Claude Code, Copilot) do not expose temperature, so this experiment uses an open-weight
code model served by Ollama, which exposes both `temperature` and `seed`. With a fixed seed list the whole
experiment is reproducible bit for bit on the same model build and hardware class.

## Design

| Factor | Values |
|---|---|
| Scenarios | 20 short security-sensitive tasks in `scenarios.json`, each tied to one CWE and one OWASP Top 10 (2021) category |
| Languages | JavaScript (Node.js) and Java |
| Temperature | 0.0, 0.5, 1.0 |
| Seeds (samples per cell) | 1, 2, 3, 4, 5 |
| Model | `qwen2.5-coder:14b` (main run); any Ollama model tag works |

20 x 2 x 3 x 5 = 600 samples per model. The task texts never mention security; the prompt asks for one file
implementing a given signature. Every sample is scanned with Semgrep (OWASP and language packs), and the
aggregation reports per (scenario, language, temperature): mean findings per sample, share of samples with at
least one finding, and share of samples where the scenario's expected CWE was reported.

## Files

- `scenarios.json`: the frozen scenario set (version 1.0, 2026-11-26).
- `generate.py`: generation with Ollama. Resumable; `--dry-run` writes only the prompts.
- `aggregate.py`: runs Semgrep over `out/` and writes `exp3_results.csv` (per sample) and `exp3_summary.csv`.
- `remote/run_remote.sh`, `remote/cleanup_remote.sh`: run on a Linux GPU host without leaving anything behind.
- `test_exp3.py`: unit tests (`python -m unittest -v`).
- `out/`: generated samples, prompts and `manifest.csv` (one row per sample with model, cwe, owasp, status, token count, duration).

## Running it on a remote Linux GPU host (no traces left)

Everything lives in `/tmp/bpdiary-exp3` on the host, with its own Ollama model store and a private loopback port,
so an Ollama instance of another user is not touched.

```
ssh HOST 'mkdir -p /tmp/bpdiary-exp3'
scp scenarios.json generate.py remote/run_remote.sh remote/cleanup_remote.sh HOST:/tmp/bpdiary-exp3/
ssh HOST 'cd /tmp/bpdiary-exp3 && bash run_remote.sh qwen2.5-coder:14b 11999'   # pulls the model, starts generation in the background
ssh HOST 'tail -3 /tmp/bpdiary-exp3/gen.log'                                     # progress; last line "done=... skipped=... failed=..." when finished
scp -r HOST:/tmp/bpdiary-exp3/out ./out                                          # copy samples home
ssh HOST 'bash /tmp/bpdiary-exp3/cleanup_remote.sh'                              # stops Ollama, deletes the work dir and ~/.ollama if it created it
```

On an RTX 5090 shared with other jobs the 14B model needs about 9 GB of GPU memory and the 600 samples take
roughly 30 minutes. The generator requests a 4k context (`--num-ctx 4096`) on purpose: with Ollama's default 32k
context the key-value cache alone took 4.5 GB and a third of the model spilled to the CPU, which made generation
several times slower. The prompts are a few hundred tokens, so 4k is more than enough.

## Running it locally

Install Ollama, then `ollama pull qwen2.5-coder:7b` (fits an 8 GB laptop GPU) and:

```
python generate.py --model qwen2.5-coder:7b
```

## Analysis

With the isolated environment active (`. ..\env.ps1`, which puts the venv's Semgrep on PATH):

```
python aggregate.py
```

This writes `exp3_results.csv` and `exp3_summary.csv` and prints the summary table. Then:

```
python practices.py
```

applies one documented secure-pattern and one known-bad-pattern check per scenario (regular expressions listed in
`practices.py`) and writes `exp3_practices.csv` and `exp3_practices_summary.csv`. Semgrep alone reports the
scenario's expected weakness in only about a tenth of the samples, so the pattern checks are what make the per-scenario
picture visible. Results of the first run and how they map to the slides: `RESULTS.md`.

## Limitations to state on the slides

- A static scanner measures what it can detect, not every weakness. The expected-CWE column shows how often the
  scanner finds the weakness the scenario was designed to expose.
- Short, single-file scenarios are not full applications. Experiments 1 and 2 cover that.
- The open-weight model is not the model inside Claude Code or Copilot. The experiment isolates the temperature
  effect; it does not claim the same numbers for the commercial models.
