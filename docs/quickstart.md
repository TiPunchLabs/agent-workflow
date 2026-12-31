# Quick start

🇬🇧 **English** | 🇫🇷 [Français](quickstart.fr.md)

From `git clone` to a running pilot, a registered project, a first mission and a first
« Fais-moi le point », on one page. It is written for someone who already uses a coding agent.
The shell commands of sections 1–4 and 7 were run in a fresh clone and their outputs are copied
from those runs; the commands that change the live Herdr App window or start an agent (sections 4
and 5) say so where they appear. Paths like `/home/you/...` stand for your own absolute paths.

## 1. Prerequisites

| Tool | Check | Used for |
|---|---|---|
| Linux, git | `git --version` | the station and your projects |
| Python ≥ 3.11 (stdlib only) | `python3 --version` | `bin/aw` |
| [Herdr App](https://herdr.dev) (`herdr-app`, `hc`) | `herdr-app --version && hc --version` | the window and the agents' terminals (default) |
| Herdr TUI (`herdr`), optional | `herdr --version` | fallback when you don't use Herdr App |
| [Claude Code](https://code.claude.com/docs/en/overview) | `claude --version` | pilot and executors |
| [Codex CLI](https://github.com/openai/codex) | `codex --version` | independent reviewer |
| `jq` | `jq --version` | Herdr TUI commands |
| `inotifywait` (package `inotify-tools`), optional | `command -v inotifywait` | notifications (`bin/aw-watch`) |

Each check prints a version (or a path for `inotifywait`). Versions checked for this guide:
Herdr App 0.1.20, hc 0.1.23, Herdr 0.9.5, Claude Code 2.1.337, Codex CLI 0.172.0.

## 2. Clone

```bash
git clone https://github.com/TiPunchLabs/agent-workflow.git && cd agent-workflow
```

The rest of this page runs from this folder: the station's folder.

## 3. Registries: register the station and a first project

The registries are machine-local, gitignored TOML files. `bin/aw` does not expand `~` or
environment variables, so write absolute paths. The full schema with comments is in
[`../projects.example.toml`](../projects.example.toml) and
[`../missions.example.toml`](../missions.example.toml).

Create `projects.local.toml` with your editor. A minimal valid file, for a station cloned to
`/home/you/agent-workflow` and a project in `/home/you/code/my-app`:

```toml
schema = 1

[pilot]
folder = "/home/you/agent-workflow"
agent_name = "pilotage"
kind = "claude"
start_args = ["--permission-mode", "acceptEdits", "--allowedTools", "Bash(bin/aw:*)", "Bash(herdr:*)", "Bash(git -C:*)", "Bash(jq:*)"]
label = "PILOTAGE — Claude"
correction_cycles_default = 2

[reviewer]
label = "REVUE — Codex"
agent_name = "review"
kind = "codex"
cwd = "/home/you/agent-workflow"
start_args = ["-C", "/home/you/agent-workflow", "-c", "check_for_update_on_startup=false"]

[[projects]]
id = "my-app"
path = "/home/you/code/my-app"
missions_dir = "docs/missions"
family = "application"               # website | application | video | course
default_branch = "main"
artifact_convention = "laptop-bootstrap-v1"
max_reviews = 3
executor_default = "claude"
reviewer_default = "codex"
executor_args = ["--permission-mode", "acceptEdits"]
```

The Herdr TUI fields of the template (`herdr_workspace`, `pane`, `[projects.herdr]`) are not
needed with Herdr App; `bin/aw check` does not require them.

Then start with empty missions and attention ledgers, create the project's missions folder,
and validate:

```bash
printf 'schema = 1\n' > missions.local.toml
printf 'schema = 1\n' > state/attention.local.toml
mkdir -p /home/you/code/my-app/docs/missions
bin/aw check
```

Expected output (the second line only when the panel data changed):

```text
OK: 1 project(s), 0 mission(s), 0 error(s), 0 warning(s)
PUBLISHED /home/you/agent-workflow/.amw-herdr.json
```

You can also register the project later by asking the pilot to do it; it edits
`projects.local.toml` and runs `bin/aw check` itself.

## 4. Install the Herdr App layout

```bash
herdr-app/install.sh
```

```text
installed into /home/you/.config/herdr-app: 57 added, 0 updated, 0 unchanged; backup: none
show it: herdr-app do layout.switch --name tipunch-native   (previous layout: --name tipunch-mission)
```

A second run reports `0 added, 0 updated, 57 unchanged`. `herdr-app/install.sh --check` only
reports drift. Set `HERDR_APP_HOME` to install elsewhere than `~/.config/herdr-app`. Then
switch your window to the layout:

```bash
herdr-app do layout.switch --name tipunch-native     # fallback: --name tipunch-mission
```

This changes the open Herdr App window (it was not run while testing this guide). Details:
[`../herdr-app/README.md`](../herdr-app/README.md).

## 5. Start the pilot

**Herdr App (default).** Open a terminal in the window, `cd` to the station folder, register
that terminal as the only pilot, then start Claude Code in it with the `[pilot].start_args`:

```bash
cd /home/you/agent-workflow
bin/aw herdr pilot
claude --permission-mode acceptEdits --allowedTools "Bash(bin/aw:*)" "Bash(herdr:*)" "Bash(git -C:*)" "Bash(jq:*)"
```

`bin/aw herdr pilot` labels the terminal (`amw.role=pilot`), renames its tab « Poste de pilotage »
and ends with `PILOT <terminal>`. Run it from a terminal of the Herdr App window: elsewhere it
stops with `FAIL no terminal given and HC_TERMINAL_ID is unset (not inside Herdr App?)`. Check with
`bin/aw herdr status` (last line `pilot: <terminal>`). Until a pilot is registered, the 01 —
ÉQUIPE panel shows « Pilote · 0 ». These commands act on the live window and were not run while
testing this guide; their behaviour is documented in [`../CLAUDE.md`](../CLAUDE.md) §4c.

**Herdr TUI (fallback).** Run `herdr`, open a shell pane at the station folder, then:

```bash
herdr agent start pilotage --kind claude --pane "$HERDR_PANE_ID" -- \
  --permission-mode acceptEdits --allowedTools "Bash(bin/aw:*)" "Bash(herdr:*)" "Bash(git -C:*)" "Bash(jq:*)"
herdr pane rename "$HERDR_PANE_ID" "PILOTAGE — Claude"
```

The pilot reads [`../CLAUDE.md`](../CLAUDE.md) on start. It talks to you in French (set in
`CLAUDE.md`); its artifacts are in English.

## 6. Your first mission

In the pilot, say what you want, in a few words:

> « Nouvelle mission sur my-app : ajouter un endpoint /health qui renvoie la version »

The pilot opens an ordinary session and leaves when you want to work with the model yourself
(« ouvre-moi une session sur my-app pour explorer… »). Here you ask for a result, so it runs a
mission, as thick as the need. The smallest one leaves a `mission.md` of a few lines and a registry
entry, uses a native subagent or one executor, and ends with a short answer. For a complete one it:

1. reads the project and writes `mission.md` in
   `/home/you/code/my-app/docs/missions/<YYYY-MM-DD>-<slug>/` (objective, acceptance criteria
   with their verification, assumptions, limits, review cap);
2. records the mission in `missions.local.toml` and runs `bin/aw check`;
3. starts an executor (a separate Claude Code session in the project folder) that delivers
   `report.md`, then, when the risk calls for it, a Codex reviewer that writes
   `reviews/review-N.md`;
4. routes corrections and new reviews until the criteria hold or the review cap is reached.

Your mandate can cover several actions (« … jusqu'à la pull request »): it does not ask again for
what you named. It comes back for the reserved decisions: a significant change of scope, an
irreversible operation, production, a review cycle beyond the cap, anything you did not name, or a blocker it cannot clear (a permission or trust dialog of an
agent, for example: it never answers those itself). Each request comes with a recommendation,
an alternative and the consequences. Full lifecycle: [`../CLAUDE.md`](../CLAUDE.md) §2–§3.

## 7. « Fais-moi le point »

Say « Fais-moi le point » in the pilot at any time. It is read-only: you get the decisions
waiting for you (one short block each), then one line per active mission with its last
verifiable state and next action. « Reprends la mission <id> » chains the steps already
authorized and stops at your next decision.

The pilot builds the point from `bin/aw point`, which you can run yourself. With one mission in
framing and one open decision it prints:

```text
# Point — 2026-11-28T19:47-04:00

## Decisions for the owner (1)
- [my-app/2026-11-28-health-endpoint] D1: Expose the version string publicly on /health?
    recommendation: Yes, it is already in the public changelog.
    alternative: Return only {status: ok}.

## Active missions (1)
- my-app/2026-11-28-health-endpoint [framing] owner=pilot version=- reviews=0/3
    next: Owner: confirm the acceptance criteria in mission.md.
    NEW mission.md (mission, final, verdict=-, 2026-11-28T19:47-04:00)

## Closed missions: 0 (no new artifact)
```

## 8. Where things land

| What | Where |
|---|---|
| `mission.md`, `report.md`, `reviews/review-N.md`, `AUDIT.md` | the project: `<path>/<missions_dir>/<YYYY-MM-DD>-<slug>/` |
| projects, pilot, reviewer | `projects.local.toml` (station folder) |
| missions, steps, criteria, decisions, resume state | `missions.local.toml` |
| handled artifacts, review attempts | `state/*.local.toml` (append-only) |
| Herdr App panel data | `.amw-herdr.json`, generated by `bin/aw`, never edited |

Nothing is lost when an agent or the window restarts: the next session resumes from these files.

## 9. Troubleshooting

| You see | Cause | Fix |
|---|---|---|
| `FAIL pilot.folder missing or not a directory` and `path not a directory: /path/to/example-app` | `projects.example.toml` copied without editing it | write absolute paths (section 3) |
| `FAIL mission example-app/2026-01-01-example-mission: dir not found …` | `missions.example.toml` copied as is: its example mission points to a project that does not exist | `printf 'schema = 1\n' > missions.local.toml` |
| `FAIL project my-app: missions_dir not found: /home/you/code/my-app/docs/missions` | the project has no missions folder yet | `mkdir -p` it, then `bin/aw check` |
| `FAIL toml: Expected ']' at the end of a table declaration (at line 2, column 7)` | TOML syntax error | fix the line named in the message |
| `FAIL mission <id>: unknown project <x>` | a mission's `project` does not match any `[[projects]].id` | align the ids |
| `herdr-app not found in PATH` (from `herdr-app/install.sh`) | Herdr App not installed or not on `PATH` | install Herdr App, check `herdr-app --version` |
| `FAIL no terminal given and HC_TERMINAL_ID is unset (not inside Herdr App?)` | `bin/aw herdr pilot` run outside a Herdr App terminal | run it in a terminal of the window |
| « Pilote · 0 » in the window | no terminal registered as pilot, or several | `bin/aw herdr status`, then `bin/aw herdr pilot` in the pilot's terminal |

More symptoms of the window: [`../herdr-app/README.md`](../herdr-app/README.md#troubleshooting).

## 10. Next steps

- Daily use, restarts, notifications and checks: [`../README.md`](../README.md).
- Pilot rules (lifecycle, hand-offs, reserved decisions, labels): [`../CLAUDE.md`](../CLAUDE.md).
- Reviewer rules and review format: [`../AGENTS.md`](../AGENTS.md).
- Components and where each piece of state lives: [`architecture.md`](architecture.md).
- Tests, lint and pre-commit: [`development.md`](development.md).
