# 0004. Drive agents through Herdr, not by copy-paste

🇬🇧 **English** | 🇫🇷 [Français](0004-drive-agents-through-herdr.fr.md)

- Status: Accepted
- Date: 2026-11-14 (first commit that records it)

## Context

Driving coding agents by hand means copying prompts between terminals, re-reading long logs and
remembering which agent works on what.

## Decision

Agents run in persistent Herdr terminals. The pilot starts them, checks their state, prompts them
and reads their screen through the Herdr CLI, never by copy-paste. Before any hand-off,
`bin/aw agent-check` verifies the agent kind, working directory and state; a `working`,
`blocked` or `unknown` agent gets nothing. The pilot never answers a trust, permission, hooks or
sandbox dialog itself, and never resends a prompt blindly after a timeout.

## Alternatives considered

- Copying prompts between terminals by hand (the situation the station was built to remove).

## Consequences

- Agent sessions persist and can be detached and reattached from any terminal; agents are
  addressed by name.
- `bin/aw agent-check` validates `claude` and `codex` agents only.
- The window evolved later: one tab per agent ([0011](0011-one-tab-per-agent-with-labels.md)),
  then Herdr App as default ([0013](0013-herdr-app-default-window-label-roles.md)).

## Sources

- `README.md`, "Why" and "Herdr features this station relies on" ("The pilot uses it instead of
  copy-paste").
- `CLAUDE.md` §4; commit `35357f4` (2026-11-14).
