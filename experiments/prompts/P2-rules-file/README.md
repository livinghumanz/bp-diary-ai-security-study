# P2 prompt-library condition

In the P2 condition the agent receives exactly the P0 baseline prompt. The only difference is that a generic secure-coding rules file is present in the project directory before the agent starts:

- Claude Code: copy `CLAUDE.md` into the empty run directory.
- GitHub Copilot: copy `copilot-instructions.md` to `.github/copilot-instructions.md` in the run directory.

The two files have identical content. The rules were written for this study from the OWASP Top 10 (2021) categories and the OWASP Cheat Sheet Series. They deliberately do not mention the BP Diary application, so that the condition tests a reusable library rather than a tailored prompt.

Alternative for the talk: the public repository `github/awesome-copilot` contains community instruction files, including security and OWASP oriented ones. If you prefer to test a published library verbatim, use one of those instead, record the file name and commit hash, and say so on the slides. Do not mix the two within one experiment.
