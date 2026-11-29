# 0005. File-based state: local registries, versioned templates, append-only ledgers

🇬🇧 **English** | 🇫🇷 [Français](0005-file-based-state.fr.md)

- Status: Accepted
- Date: 2026-11-14 (first commit that records it)

## Context

Missions span several sessions, agents and restarts. A restarted agent, or a different one, must
pick up where the last one stopped, and an artifact version must never be reviewed or relaunched
twice.

## Decision

- All resume state lives in plain files: TOML registries (`projects.local.toml`,
  `missions.local.toml`) and Markdown artifacts. The registry holds pointers and resume state;
  `mission.md`, `report.md` and `review-N.md` stay in the project's mission folder.
- The registries are machine-local and gitignored, because they hold absolute paths, pane and
  session ids. Versioned `*.example.toml` templates document their schema.
- Ledgers in `state/` are append-only. `bin/aw ack` records each handled artifact version by
  sha256 in `state/transitions.local.toml`; an artifact already acked with the same sha256
  returns `ALREADY_HANDLED` (exit 3) and is never reviewed or relaunched again. Review attempts
  go to `state/reviews.local.toml` (`bin/aw review-log`).
- Registries are edited by hand, then validated with `bin/aw check`; a valid entry is never
  overwritten.

## Consequences

- A restarted agent, or a different one, picks up where the last one stopped.
- Each machine creates its own `*.local.toml` from the templates; `bin/aw` does not expand `~` or
  environment variables, so paths are absolute.
- Generated window data (`.amw-herdr.json`) follows the same rule: written by `bin/aw` only
  ([0013](0013-herdr-app-default-window-label-roles.md)).

## Sources

- `docs/architecture.md`, "Where state lives" and "Design choices".
- `CLAUDE.md` §0 and §4 (`ALREADY_HANDLED`); `.gitignore` comment on machine-local pilot state.
- `README.md` ("Everything needed to resume lives in plain files", "Setup details").
- Commit `35357f4` (2026-11-14); template row in `CLAUDE.md` added by `02b5e33` (2026-11-16).
