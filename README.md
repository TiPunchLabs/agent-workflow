# agent-workflow — pilot station

🇬🇧 **English** | 🇫🇷 [Français](README.fr.md)

A small, file-based control room for running **several AI coding agents on several
projects at once**, while keeping the human owner's attention for the decisions that
matter. It is built on [Herdr](https://herdr.dev) (a terminal workspace manager for AI
coding agents), [Claude Code](https://code.claude.com/docs/en/overview) and
[Codex CLI](https://github.com/openai/codex).

## Why

Driving coding agents by hand means copying prompts between terminals, re-reading long
logs, and remembering which agent works on what. This station turns that into a
repeatable mission loop:

- one **pilot** agent frames each mission, splits it into verifiable steps, dispatches
  them and routes reviews;
- each step is done by a separate **executor** agent in the project folder;
- an independent **reviewer** agent (a different model) checks the result adversarially;
- the **owner** only takes the reserved decisions (scope, merge, publication, extra
  review cycles) and asks for a status in one sentence.

Everything needed to resume lives in plain files (TOML registries + Markdown artifacts),
so a restarted agent, or a different one, picks up where the last one stopped.
A target is measured: the owner's active time per mission stays ≤ 20 % of doing the work
without the workflow (`bin/aw attention summary`).

## How it works

```
 Owner ── « Fais-moi le point » / « Reprends la mission <id> » ──┐
                                                                 ▼
 ┌────────────────── Herdr session (persistent, detachable) ─────────────────┐
 │  PILOTAGE — Claude  (this folder; rules: CLAUDE.md)                       │
 │     │ frames mission.md, dispatches, routes reviews, records state        │
 │     ├──► EXÉCUTION — <project>   Claude Code in the project folder        │
 │     │        writes code + report.md (Verdict:, Version: <sha>)           │
 │     ├──► REVUE — Codex           independent reviewer (rules: AGENTS.md)  │
 │     │        writes review-N.md (VERDICT:, findings, AC table)            │
 │     └──► REVUE SECOURS — Claude  fallback reviewer when Codex is out      │
 │  NOTIFICATIONS tab: bin/aw-watch → Herdr notification on new artifacts    │
 └───────────────────────────────────────────────────────────────────────────┘
        │ pointers + resume state                  │ artifacts
        ▼                                          ▼
 projects.local.toml / missions.local.toml   <project>/docs/missions/<date>-<slug>/
 state/*.local.toml (append-only ledgers)    mission.md, report.md, review-N.md
```

| Role | Who | Writes |
|---|---|---|
| Pilot | Claude Code session `pilotage`, started in this folder | `mission.md`, registries, decisions |
| Executor | a **separate** Claude Code session in the project folder | code, `report.md` |
| Reviewer | Codex session `review` (fallback: a fresh Claude Code session `review-claude`) | `review-N.md` only |
| Arbiter | the owner | reserved decisions (scope, merge, publication, cycles beyond the cap) |

Full pilot rules: [`CLAUDE.md`](CLAUDE.md). Reviewer and common rules: [`AGENTS.md`](AGENTS.md).

## Herdr features this station relies on

[Herdr](https://herdr.dev) ([source](https://github.com/herdrdev/herdr),
[agent guide](https://herdr.dev/agent-guide.md)) keeps agents running in persistent
terminals and exposes them through a CLI/socket API. The pilot uses it instead of
copy-paste:

| Need | Herdr command used |
|---|---|
| Persistent session, detach/reattach from any terminal | `herdr` |
| One workspace per area, tabs and panes inside | `herdr workspace …`, `herdr tab create`, `herdr pane split --cwd <path>` |
| Labels visible in pane borders and the sidebar | `herdr pane rename <pane> "<label>"` |
| Start a named agent of a given kind in a pane | `herdr agent start <name> --kind claude\|codex --pane <id> -- <args>` |
| Know if an agent is `idle`, `working`, `blocked` or `done` before sending anything | `herdr agent get <name>` (wrapped by `bin/aw agent-check`) |
| Send a prompt to an agent | `herdr agent prompt <name> "<text>"` |
| Read what an agent shows (e.g. a permission dialog) | `herdr agent read <name> --source visible\|recent-unwrapped` |
| Desktop notification when an artifact is written | `herdr notification show` (used by `bin/aw-watch`) |
| Git worktrees for parallel steps | `herdr worktree …` |

Safety rules applied on top: the pilot never answers a trust, permission, hooks or
sandbox dialog itself, never resends a prompt blindly after a timeout, and only closes
panes it created.

## Using several coding agents

- **Different models, different roles.** Claude Code pilots and executes; Codex reviews,
  so the review is not done by the model that wrote the code.
- **Several executors in parallel.** One executor pane per mission or step, each in its
  own project folder, or in its own git worktree when steps touch the same repository.
  Steps run in parallel only when their files and effects are isolated.
- **Fallback reviewer.** If Codex hits its usage limit (`bin/aw codex-signal` →
  `QUOTA_EXHAUSTED`), the pilot can hand the review to a fresh Claude Code session, then
  returns to Codex as soon as it is available. `bin/aw review-status` prevents two
  reviews of the same cycle and commit.
- **Other agent kinds.** Herdr can start many agent CLIs (`--kind`, see the
  [Herdr docs](https://herdr.dev)); `bin/aw agent-check` currently validates `claude` and
  `codex` only.
- **No double work.** `bin/aw ack` records each handled artifact by sha256; an artifact
  already handled returns `ALREADY_HANDLED` and is never reviewed or relaunched again.

## Quick start

Prerequisites: Linux, Python ≥ 3.11 (stdlib only), [Herdr](https://herdr.dev),
[Claude Code](https://code.claude.com/docs/en/overview), [Codex CLI](https://github.com/openai/codex),
`jq`, and `inotifywait` (package `inotify-tools`) for notifications.

```bash
# 1. Clone and create the machine-local registries from the templates
git clone https://github.com/TiPunchLabs/agent-workflow.git && cd agent-workflow
cp projects.example.toml projects.local.toml        # replace every /path/to/... with absolute paths
cp missions.example.toml missions.local.toml        # or keep only: schema = 1
cp state/attention.example.toml state/attention.local.toml
bin/aw check                                         # must print OK

# 2. Open Herdr, create a workspace for the station, and start the pilot in a pane at this folder
herdr
herdr agent start pilotage --kind claude --pane "$HERDR_PANE_ID" -- \
  --permission-mode acceptEdits --allowedTools "Bash(bin/aw:*)" "Bash(herdr:*)" "Bash(git -C:*)" "Bash(jq:*)"
herdr pane rename "$HERDR_PANE_ID" "PILOTAGE — Claude"
```

3. In the pilot pane, register a project in `projects.local.toml` (or ask the pilot),
   then say « Nouvelle mission sur <projet> : … ». The pilot talks to the owner in French
   (configurable in `CLAUDE.md`); artifacts are in English.
4. Ask « Fais-moi le point » whenever you want the decisions waiting for you.

## Daily use

In the `pilotage` pane:
- **« Fais-moi le point »** — read-only: grouped decisions + one line per active mission.
- **« Reprends la mission <id> »** — chains the steps already authorized (corrections,
  reviews) and stops at the owner's decisions.
- New idea: « Nouvelle mission sur <projet> : … ».

Find the pilot at a glance: `herdr agent focus pilotage`. Pane labels (workspace `w2D`):
`PILOTAGE — Claude`, `REVUE — Codex`, `REVUE SECOURS — Claude` (temporary),
`EXÉCUTION — <projet>` (temporary), `NOTIFICATIONS` (tab `Notifications`). Labels show in
each pane's border and in the Herdr sidebar (workspaces, tabs, agents and their states);
`config.toml` has no custom keybinding, so the sidebar uses Herdr's defaults (see Herdr's
keybinding help in the TUI). No global configuration was changed for the labels.

## Setup details

The registries are machine-local and gitignored; the versioned templates document their
schema:

| Template | Copy to | Content |
|---|---|---|
| `projects.example.toml` | `projects.local.toml` | pilot, reviewers, projects, Herdr panes |
| `missions.example.toml` | `missions.local.toml` | missions, steps, decisions, resume state |
| `state/attention.example.toml` | `state/attention.local.toml` | owner's minutes and baselines |

`bin/aw` does not expand `~` or environment variables: use absolute paths.
`state/transitions.local.toml` and `state/reviews.local.toml` are created by `bin/aw ack`
and `bin/aw review-log`. Installation evidence (`report.md`, `review.md`, `evidence/`) is
kept locally and not versioned.

## (Re)start

From a shell pane at this folder in workspace `agent-workflow`:

```bash
# Pilot (start_args from projects.local.toml [pilot])
herdr agent start pilotage --kind claude --pane "$HERDR_PANE_ID" -- \
  --permission-mode acceptEdits --allowedTools "Bash(bin/aw:*)" "Bash(herdr:*)" "Bash(git -C:*)" "Bash(jq:*)"
herdr pane rename "$HERDR_PANE_ID" "PILOTAGE — Claude"
# Reviewer (in another shell pane)
herdr agent start review --kind codex --pane "$HERDR_PANE_ID" -- \
  -C "$PWD" \
  --sandbox workspace-write --ask-for-approval on-request \
  -c sandbox_workspace_write.network_access=false -c check_for_update_on_startup=false
herdr pane rename "$HERDR_PANE_ID" "REVUE — Codex"
```

Codex note: with network off, the Codex Linux sandbox refuses the Herdr unix socket
(`Operation not permitted`, observed 2026-11-14). A reviewer does not need Herdr; only
the pilot drives Herdr, from Claude Code.

State survives a restart: everything is in `missions.local.toml` and `state/`.

## Notifications (optional)

```bash
# Own tab, out of the main view; one instance only (check: pgrep -c inotifywait → 1)
P=$(herdr tab create --workspace w2D --label Notifications --cwd "$PWD" --no-focus | jq -er .result.root_pane.pane_id)
herdr pane rename "$P" NOTIFICATIONS
herdr pane run "$P" bin/aw-watch   # Herdr notification on each new report.md / review*.md
```

## Checks

```bash
bin/aw check                 # registries + paths
bin/aw point                 # what the pilot would report
bin/aw attention summary     # the owner's minutes vs baseline
```

## Repository layout

| Path | Versioned | Role |
|---|---|---|
| `CLAUDE.md` | yes | pilot rules |
| `AGENTS.md` | yes | reviewer and common rules |
| `*.fr.md` | yes | French twins of every doc above (English is authoritative) |
| `bin/aw` | yes | registry checks, status point, ack ledger, agent checks, attention, review relay |
| `bin/aw-watch` | yes | inotify watcher → Herdr notifications |
| `*.example.toml`, `state/attention.example.toml` | yes | registry templates |
| `*.local.toml`, `state/*.local.toml` | no | machine-local registries and ledgers |
| `report.md`, `review.md`, `evidence/` | no | local installation evidence |

## License

[MIT](LICENSE) © TiPunchLabs
