# 0003. Claude Code pilots and executes, Codex reviews

🇬🇧 **English** | 🇫🇷 [Français](0003-claude-code-pilots-codex-reviews.fr.md)

- Status: Accepted
- Date: 2026-11-14
- Supersedes: [0002](0002-codex-pilots.md)

## Context

The station runs several coding agents on several projects. Who frames and dispatches, who
writes the code and who checks it decides how independent the review is.

## Decision

- Pilot: a Claude Code session `pilotage` in this folder. It frames `mission.md`, splits,
  dispatches, routes reviews and records state. It never does the development work and never
  writes a review.
- Executor: a separate Claude Code session in the project folder (or its worktree). It writes
  the code and `report.md`.
- Reviewer: Codex, session `review`, rules in `AGENTS.md`. It writes `review-N.md` only and does
  not pilot, dispatch or talk to other agents through Herdr.
- Arbiter: the owner, for the reserved decisions ([0007](0007-owner-reserved-decisions-and-review-cap.md)).

## Alternatives considered

- Codex as pilot ([0002](0002-codex-pilots.md)), the arrangement replaced on 2026-11-14.

## Consequences

- The review is not done by the model that wrote the code.
- Only the pilot drives Herdr. The reviewer runs with network off; in that mode the Codex Linux
  sandbox refuses the Herdr unix socket (observed 2026-11-14), which the reviewer does not need.
- When Codex is unavailable, a fresh Claude Code session can review instead
  ([0009](0009-fallback-reviewer-relay.md)).

## Sources

- `AGENTS.md` (role revision dated 2026-11-14, reviewer rules).
- `CLAUDE.md` role table and introduction; commit `35357f4` (2026-11-14).
- `README.md`, "Using several coding agents" ("so the review is not done by the model that wrote
  the code") and the Codex note on the Herdr socket.
