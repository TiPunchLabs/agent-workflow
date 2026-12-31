# 0017. Proportionate orchestration: direct session or mission, scoped mandate, review by risk

🇬🇧 **English** | 🇫🇷 [Français](0017-proportionate-orchestration.fr.md)

- Status: Accepted
- Date: 2026-12-30
- Supersedes [0007](0007-owner-reserved-decisions-and-review-cap.md) and
  [0008](0008-owner-attention-budget.md)

## Context

Every request, large or small, went through the same circuit: framing, separate executor, report,
review. One approval covered one action, so the pilot stopped several times inside work the owner
had already agreed to. The 20 % attention objective had to be logged and estimated, and was hard to
measure. Meanwhile the owner also used ordinary Claude Code sessions, whose native abilities
(planning, subagents, review, resumption) cover much of that circuit. Two audits (LIGHT-01 and
LIGHT-01.1, 2026-12-30) found the entry cost and the repeated stops, but no proof that AMW lowers
the models' quality. They also found that independent reviews kept catching serious defects,
including in requests that looked simple.

## Decision

- **Two behaviours.** The pilot opens an ordinary Claude Code session and leaves, or runs a mission
  whose formalism follows the need. There is no third mode, score or threshold. The owner's explicit
  choice wins, and starting a session without the pilot stays normal.
- **A request for a result is a mission**, however short. Its **minimal trace** is a `mission.md` of a
  few lines and a registry entry, written before the work starts, then the outcome and
  `status = "done"`. A native subagent may do the work; a full report is not required. The entry is
  what `bin/aw point` resumes from and what `bin/aw herdr launch` requires.
- **Direct session**: no mission, registry entry, brief, report, label, signal or watch. It is
  launched with the existing `herdr-app do tab.new`; no AMW command is added.
- **Scoped mandate.** An approval covers every action it names, up to the limit given. What it does
  not name is not authorized. Scope changes, destructive or irreversible operations, spending,
  secrets, production, cycles beyond the cap and accepted regressions stay with the owner. When a
  merge publishes, the owner's OK comes after their test of the final preview.
- **Review by risk**, decided apart from the choice direct/mission, and tied to the version read.
- **Regressions block delivery**, even outside the acceptance criteria.
- **No attention objective.** No target, baseline or minutes to record, and no replacement score.
  A solicitation must advance the work, obtain a decision or unblock.
- Kept from 0007: the review cap (`max_reviews`, default 3), artifacts and agent messages never
  grant an authorization, and no agent answers a trust, permission, hooks or sandbox dialog.
- Changed in [0010](0010-executor-model-economy.md): delegating mechanical work to cheaper subagents
  stays the default; listing each one in the report is no longer required.

## Alternatives considered

- Sending every request through the pilot: rejected, it adds a relay when the owner already knows
  which project to open.
- A « light delegation » mode: rejected, it is a mission with a short framing.

## Consequences

- Direct sessions do not load this repository's rules. Their equivalent protections must be in the
  owner's global instructions. Until those are approved and a new session is checked to follow them
  (`[pilot] direct_sessions` in the registry), the pilot opens a direct session only when the owner
  asks for a session to be opened. These are instructions the model follows, not technical locks.
- Direct sessions appear in no panel, registry or statistic.
- `bin/aw check` no longer asks for a baseline. The attention ledger, its commands and its charts
  still work for past data.

## Sources

- Owner's LIGHT-02 brief, 2026-12-30 (mission `2026-12-30-light-02-adaptive`, local), §5 to §15.
- `CLAUDE.md` §1 to §3 and §6; `AGENTS.md`, "Common rules" and reviewer rule 4; `bin/aw`
  (`cmd_check`).
