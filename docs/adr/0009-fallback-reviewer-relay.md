# 0009. Fallback reviewer: relay to a fresh Claude Code session

🇬🇧 **English** | 🇫🇷 [Français](0009-fallback-reviewer-relay.fr.md)

- Status: Accepted
- Date: 2026-11-14 (first commit that records it)

## Context

Codex is the reviewer ([0003](0003-claude-code-pilots-codex-reviews.md)). When it hits its usage
limit, reviews stall.

## Decision

- A fallback reviewer `review-claude` takes the review: a fresh Claude Code session in its own
  tab, distinct from the pilot and from the executor (different session id), started for one
  review and closed after it.
- Triggers: on the owner's command, or automatically only if the mission allows it
  (`fallback_allowed`), the Codex attempt for this cycle and SHA has ended, and
  `bin/aw codex-signal` returns `QUOTA_EXHAUSTED`. `ENDED` without a quota error or `AMBIGUOUS`
  never switch automatically.
- Before any dispatch, `bin/aw review-status <mission> <cycle> <sha>` prevents two reviews of the
  same cycle and SHA (`REUSE`, `ACTIVE`, `NONE`); every attempt is logged in
  `state/reviews.local.toml` with its reason.
- Codex is first choice again as soon as it is available. If a mission sets
  `review_requires_codex = true`, a fallback verdict never closes the cycle.

## Consequences

- Reviews continue when Codex is out, by a session distinct from the executor; the fallback
  review is done by Claude Code, the same tool as the executor. A mission that needs a Codex
  verdict sets `review_requires_codex = true`.
- Buying credits or switching accounts is out of scope.

## Sources

- `CLAUDE.md` §4b; `README.md`, "Using several coding agents".
- `bin/aw` (`codex-signal`, `review-status`, `review-log`); `missions.example.toml`
  (`fallback_allowed`, `review_requires_codex`); `projects.example.toml` (`[fallback_reviewer]`).
- Commit `35357f4` (2026-11-14).
