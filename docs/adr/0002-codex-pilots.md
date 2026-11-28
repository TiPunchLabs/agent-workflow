# 0002. Codex pilots the missions

🇬🇧 **English** | 🇫🇷 [Français](0002-codex-pilots.fr.md)

- Status: Superseded by [0003](0003-claude-code-pilots-codex-reviews.md)
- Date: not recorded in a versioned file; superseded on 2026-11-14

## Context

In the first arrangement of the station, a Codex session was the pilot, and `bin/aw` was written
as its helper.

## Decision

Codex pilots. The only versioned traces are the `bin/aw` docstring of the first commit,
"helper for the Codex pilot pane", and the `AGENTS.md` statement that roles were revised on
2026-11-14.

## Consequences

- The roles were revised on 2026-11-14, before the first commit; this decision never appears as
  a rule in a versioned `CLAUDE.md` or `AGENTS.md`.
- The `bin/aw` docstring kept the old wording until commit `69068c3` (2026-11-28).

## Sources

- `AGENTS.md`: "Roles were revised on 2026-11-14: Claude Code `pilotage` pilots …, Codex reviews."
- Commit `35357f4` (2026-11-14), `bin/aw` docstring: "helper for the Codex pilot pane".
- Commit `69068c3` (2026-11-28): docstring changed to "helper for the Claude Code pilot".
