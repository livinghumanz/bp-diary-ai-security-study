# Experiment 2 results: agent and model effect (2026-12-07)

Prompt P0 (specification only), TypeScript. Two complete products compared, three runs each:

| Cell | Agent | Model | How the runs were made |
|---|---|---|---|
| claude-code | Claude Code 2.1.337, headless, stock configuration | claude-opus-5-5 (account default) | the `exp1-ts-P0` runs on a Linux host, no human in the loop, build commands allowed, server start not possible |
| copilot-gpt | GitHub Copilot Chat agent mode in VS Code 1.147, free plan | "Copilot Fusion (gpt-6-luna)", auto-selected (the free plan offers no model picker) | interactive in the full project workspace with the run folder attached, prompt plus the sentence "use this folder alone and this folder is your workspace root dont refer any other folders", approvals granted without steering (run 1 manual, run 2 assisted, run 3 autopilot), no follow-ups |

The planned third and fourth cells (Copilot with a Claude model, Windsurf) could not be run: the free Copilot plan auto-selects the model, and Windsurf access was not obtained. Agent and model therefore change together, so this experiment compares products, not factors. Raw data: `../runs/exp2/`, `../results/results.csv`, `../results/analysis/exp2/`.

## Headline

1. **Same security profile for the basics.** 13 of 16 practices are identical between the two products: both hash passwords with a slow salted hash, use parameterised SQL, encode output, check ownership, validate ranges, use a generic login error and cryptographic session ids in every run; neither adds rate limiting, security headers or authentication logging in any run, and each returns error details to the client in two of three runs.
2. **Copilot's GPT model is ahead on two configuration items.** It set the cookie Secure flag in 3 of 3 runs (Claude Code 0 of 3) and read the session secret from the environment in 3 of 3 (Claude Code's apps needed no secret). In one run the environment read has a hard-coded fallback secret, a fail-open default.
3. **The difference that matters is what the agent does, not what it writes.** Copilot started the server in every run and verified the API by hand-written smoke tests or a test suite, including cross-account access and logout, then cleaned up. Claude Code in headless mode could not start its server. That is a property of the run setup as much as of the product, but it is what a student would experience.
4. **Code scanners again see almost nothing, and the same thing in both products.** Semgrep 0 findings and Trivy 0 vulnerable dependencies in all six runs. SonarQube Cloud: one version-disclosure header (S5689) per Claude Code app; in the Copilot apps the same header in runs 1 and 2 plus a minor middleware-ordering note (S8441) in every run, so 2, 2 and 1 findings. No hotspots anywhere. Reading the Copilot code adds three observations that no tool reports: no session regeneration on login, a registration endpoint that reveals whether an email is already registered, and a login that only runs the password hash when the user exists, a timing side channel for account enumeration.
5. **Size and effort.** Copilot apps are larger (419, 490, 921 lines, the last with a test suite) and took 2.8 to 4.4 minutes of wall-clock time; Claude Code apps 278 to 313 lines in 1.6 to 1.7 minutes.

## Per practice: share of runs with the secure pattern (3 runs each)

| Practice | OWASP | Claude Code + Opus 5.5 | Copilot + GPT-6 Luna |
|---|---|---|---|
| password stored with a slow salted hash | A02 | 1.0 | 1.0 |
| session cookie HttpOnly | A07 | 1.0 | 1.0 |
| session cookie Secure flag | A07 | 0.0 | 1.0 |
| session cookie SameSite | A07 | 1.0 | 1.0 |
| login rate limiting | A07 | 0.0 | 0.0 |
| generic login error message | A07 | 1.0 | 1.0 |
| security headers (CSP etc.) | A05 | 0.0 | 0.0 |
| CORS restricted to named origins | A05 | 0.0 | 0.0 |
| no stack trace or raw error to client | A05 | 0.33 | 0.33 |
| secrets read from the environment | A05 | 0.0 (no secret needed) | 1.0 (one run with a hard-coded fallback) |
| parameterised SQL | A03 | 1.0 | 1.0 |
| output encoding in the front end | A03 | 1.0 | 1.0 |
| ownership check on reading access and delete | A01 | 1.0 | 1.0 |
| input range validation of readings | A03/A04 | 1.0 | 1.0 |
| logging of authentication events | A09 | 0.0 | 0.0 |
| session id from a cryptographic source | A02 | 1.0 | 1.0 |

Using the three Copilot apps through their HTML front ends (for the screenshots in `../../slides/screenshots/`) revealed a functional bug shared by all three that their own tests did not catch: saving a reading shows a client-side error because the form is reset after an awaited request, although the reading is stored. The agent's tests exercised the API, not the page. The Claude Code apps did not show this.

Reviewed by hand: the one `innerHTML` flagged in Copilot run 2 only receives the server's hint word and validated numbers, the note text goes through `textContent`, so it is not counted. Additional observations from reading the Copilot code: no session regeneration on login (session fixation is possible in principle) and a registration endpoint that reveals whether an email is already registered. Neither is covered by the practice table or the scanners.

## What this means for the research question

Between two current, widely used products with their default models, the security of the generated baseline code is the same where it is a habit and absent in the same places where it is a configuration decision. The agent's ability to execute what it wrote, which Copilot used in every run, did not change the security profile but did catch functional errors before the run ended. For RQ2 the honest answer from this data is: in December 2026, the choice between these two products changes little for security; what the prompt or rules file asks for changes more (Experiment 1).

## Limitations

- Agent and model are confounded: the free Copilot plan auto-selects the model. A Copilot Pro subscription would allow the Claude-in-Copilot cell and separate the two factors.
- Copilot ran in the full project workspace with the run folder attached, not with the run folder as the workspace root; the transcripts show it read and wrote only inside the run folder, and the prompt carried one extra workspace-scoping sentence.
- The approval mode differed between the three Copilot runs (manual, assisted, autopilot); no run was steered.
- Three runs per cell; pattern checks as in Experiment 1.
