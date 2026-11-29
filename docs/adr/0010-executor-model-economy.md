# 0010. Model economy: executors delegate mechanical work to cheaper models

🇬🇧 **English** | 🇫🇷 [Français](0010-executor-model-economy.fr.md)

- Status: Accepted
- Date: 2026-11-16 (owner decision)

## Context

An executor runs on the model its mission requires. Much of its work is mechanical: running and
watching test chains, captures, parsing logs, searches, assembling reports.

## Decision

- The executor keeps the mission's model for its own session, but decides autonomously to
  delegate tasks to subagents running a cheaper appropriate model (e.g. Sonnet or Haiku).
- Mechanical and verification work goes to the cheaper model by default; design, artistic and
  product-code decisions stay on the mission's model unless purely mechanical.
- Every hand-off states this; `report.md` lists each delegation (task, subagent model) and
  confirms the executor session's own model.
- A mission that needs a stricter rule says so explicitly in `mission.md`.

## Consequences

- The expensive model is not consumed by mechanical work.
- Delegations are visible to the reviewer through `report.md`.

## Sources

- `CLAUDE.md` §2 step 3 ("Model economy (general principle, owner decision 2026-11-16)").
- Commit `02b5e33` (2026-11-16, "docs(pilot): make model economy a general executor principle").
