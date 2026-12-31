# 0008. Owner attention budget: at most 20 % of the baseline

🇬🇧 **English** | 🇫🇷 [Français](0008-owner-attention-budget.fr.md)

- Status: Superseded by [0017](0017-proportionate-orchestration.md)
- Date: 2026-11-14 (first commit that records it)

## Context

The station exists to keep the owner's attention for the decisions that matter. Without a
measure, it cannot tell whether a mission cost the owner more than doing the work directly.

## Decision

- Target: the owner's active time per mission stays ≤ 20 % of the baseline (doing the work
  without the workflow), set as `attention_budget_ratio = 0.20`.
- After each interaction with the owner, the pilot logs the minutes with
  `bin/aw attention add <mission> <kind> <minutes>` (`--estimated` if not timed). Compute and
  wait time never count. `bin/aw attention summary` gives the ratio.
- Every question, relay or re-read the pilot causes counts: it prepares everything already
  authorized before asking, and never asks the owner to copy a report, route a prompt or read a
  whole log.
- Above 20 %: name the step to automate or the decision to group; keep the needed validations.

## Consequences

- The owner's interface is two sentences (« Fais-moi le point », « Reprends la mission »), and
  decisions are grouped, each with a recommendation and one concrete alternative.
- The ratio is only meaningful against a baseline recorded in `state/attention.local.toml`.

## Sources

- `CLAUDE.md` introduction, §1, §3 and §6; `README.md`, "Why".
- `projects.example.toml` (`attention_budget_ratio`), `state/attention.example.toml`.
- Commit `35357f4` (2026-11-14).
