# Architecture decision records

🇬🇧 **English** | 🇫🇷 [Français](README.fr.md)

Why Agent Mission Workflow is built and operated the way it is. Each record traces to a versioned
file, a commit or a dated owner rule. Format and how to add one: [0001](0001-record-architecture-decisions.md).
The operating rules themselves are in [`../../CLAUDE.md`](../../CLAUDE.md) and [`../../AGENTS.md`](../../AGENTS.md).

| # | Title | Status | Date |
|---|---|---|---|
| [0001](0001-record-architecture-decisions.md) | Record architecture decisions | Accepted | 2026-11-28 |
| [0002](0002-codex-pilots.md) | Codex pilots the missions | Superseded by 0003 | not recorded (superseded 2026-11-14) |
| [0003](0003-claude-code-pilots-codex-reviews.md) | Claude Code pilots and executes, Codex reviews | Accepted | 2026-11-14 |
| [0004](0004-drive-agents-through-herdr.md) | Drive agents through Herdr, not by copy-paste | Accepted | 2026-11-14 |
| [0005](0005-file-based-state.md) | File-based state: local registries, versioned templates, append-only ledgers | Accepted | 2026-11-14 |
| [0006](0006-bin-aw-standard-library-only.md) | `bin/aw` uses the Python standard library only | Accepted | 2026-11-14 |
| [0007](0007-owner-reserved-decisions-and-review-cap.md) | Decisions reserved to the owner, single-action approvals, review cap | Superseded by 0017 | 2026-11-14 |
| [0008](0008-owner-attention-budget.md) | Owner attention budget: at most 20 % of the baseline | Superseded by 0017 | 2026-11-14 |
| [0009](0009-fallback-reviewer-relay.md) | Fallback reviewer: relay to a fresh Claude Code session | Accepted | 2026-11-14 |
| [0010](0010-executor-model-economy.md) | Model economy: executors delegate mechanical work to cheaper models | Accepted | 2026-11-16 |
| [0011](0011-one-tab-per-agent-with-labels.md) | One tab per mission agent, labelled with role, project and subject | Accepted | 2026-11-20 |
| [0012](0012-bilingual-documentation.md) | Every versioned document exists in English and French | Accepted | 2026-11-20 |
| [0013](0013-herdr-app-default-window-label-roles.md) | Herdr App is the default pilot window; roles come from terminal labels | Accepted | 2026-11-28 |
| [0014](0014-pre-approved-reviewer-wrappers.md) | Pre-approved wrappers for the Codex reviewer | Superseded by 0015 | 2026-11-28 |
| [0015](0015-installed-trusted-reviewer-wrappers.md) | Reviewer wrappers run as installed trusted copies | Accepted | 2026-12-02 |
| [0016](0016-native-first.md) | Native First — Extend Second — Build Last for AMW evolutions | Accepted | 2026-12-04 |
| [0017](0017-proportionate-orchestration.md) | Proportionate orchestration: direct session or mission, scoped mandate, review by risk | Accepted | 2026-12-30 |
| [0018](0018-codex-reviewer-permissions.md) | The Codex reviewer writes only its review and asks the owner | Accepted | 2026-12-30 |

Dates of 0004–0009 are those of the first commit that records the decision (`35357f4`); see each
record.
