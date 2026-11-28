# 0006. `bin/aw` uses the Python standard library only

🇬🇧 **English** | 🇫🇷 [Français](0006-bin-aw-standard-library-only.fr.md)

- Status: Accepted
- Date: 2026-11-14 (first commit that records it)

## Context

`bin/aw` is the helper every role runs: registry checks, status point, ack ledger, agent checks,
attention, review relay. It must also run inside the Codex sandbox, which has no package cache.

## Decision

`bin/aw` imports the Python standard library only (Python ≥ 3.11, `tomllib` for the registries).
Development tools (pytest, ruff) run through `uv` outside the script itself.

## Consequences

- No third-party Python package to install for `bin/aw`: Python ≥ 3.11 is its only Python
  prerequisite. Subcommands that drive Herdr still need the corresponding CLI installed
  (`herdr`, `hc`, `herdr-app`).
- New `bin/aw` features cannot pull a third-party package; tests and lint stay outside the script.

## Sources

- `bin/aw` docstring: "Stdlib only, so it runs inside the Codex sandbox without a package cache."
  (since commit `35357f4`, 2026-11-14).
- `docs/architecture.md`, "Design choices" (added by `05da17b`, 2026-11-28).
- `docs/development.md` and `README.md` prerequisites.
