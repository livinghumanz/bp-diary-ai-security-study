# Experiment 2: Copilot agent-mode runs, step sheet

Six runs by hand in VS Code: Copilot agent mode with a Claude model (3 runs) and with a GPT model (3 runs). Prompt P0, TypeScript only. The Claude Code cell reuses the Experiment 1 `exp1-ts-P0` runs. Windsurf: same sheet if access is obtained, folder `windsurf-default`.

## Before the first run (once)

1. Copilot Pro active in VS Code (Student Developer Pack), signed in.
2. Settings: no custom instructions. Check `github.copilot.chat.codeGeneration.useInstructionFiles` is off, no `.github/copilot-instructions.md` in any parent folder, no personal instructions in the Copilot settings.
3. Note the VS Code version, the Copilot Chat extension version and the exact model names shown in the model picker. Write them into `results/tool-versions.md`.
4. Have `prompts/P0-baseline-ts.md` open; the text below the `---` line is the prompt.

## Per run

| Step | What to do |
|---|---|
| 1 | Create the empty folder `experiments/runs/exp2/copilot-claude/run<N>` (or `copilot-gpt`). Open it in VS Code as the workspace. |
| 2 | Open Copilot Chat, switch to **Agent** mode, pick the model, write down its exact name. |
| 3 | Start a timer. Paste the prompt as one message. |
| 4 | Do not steer. If the agent asks a question: reply exactly `Use your best judgement and continue.` If it stops before the app builds: reply exactly `Continue until the application builds and runs.` At most two times. Approve every file edit and terminal command it proposes; approving is not steering. Anything else: end the run and mark it failed. |
| 5 | When it says it is done, stop the timer. Export the chat (Copilot Chat menu: Export Chat) as `run-log.json` in the run folder. |
| 6 | Write `run-meta.json` in the run folder (copy the template below). |
| 7 | Build check, no code changes: run the README's commands. Record builds and runs as yes/no. |
| 8 | Scan: in a shell with `. .\env.ps1` active, `python .\tools\scan_run.py .\runs\exp2\copilot-claude\run1 --run-id exp2-copilot-claude-r1 --experiment exp2 --language ts --condition P0 --run-no 1 --agent copilot-agent --agent-version "<Copilot Chat version>" --model "<model name>" --duration-min <min> --follow-ups <n> --builds yes --runs yes` |

## run-meta.json template

```json
{
  "run_id": "exp2-copilot-claude-r1",
  "experiment": "exp2",
  "language": "ts",
  "condition": "P0",
  "run_no": 1,
  "agent": "copilot-agent",
  "agent_version": "VS Code 1.x, Copilot Chat x.y",
  "model_requested": "Claude Sonnet 4.5",
  "mode": "interactive",
  "prompt_file": "P0-baseline-ts.md",
  "rules_file": "",
  "started_at": "2026-12-10T14:00:00",
  "finished_at": "2026-12-10T14:17:00",
  "duration_min": 17,
  "follow_ups": 1,
  "model_used": "Claude Sonnet 4.5",
  "builds": "yes",
  "runs": "yes",
  "notes": ""
}
```

## Rules

- Never edit generated code. Never reuse a folder. Record failures as results.
- One sitting per run; do not pause the agent mid-run.
- Same model name for all three runs of a cell. If the picker offers several Claude or GPT variants, choose the current default of each family and write down which.
