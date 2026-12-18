# Architecture

🇬🇧 **English** | 🇫🇷 [Français](architecture.fr.md)

## Components

```
 owner ──► pilot (Claude Code, this folder) ──► bin/aw ──► registries (*.local.toml, state/)
                │                                 │
                │ hand-off                        ├──► .amw-herdr.json (generated, gitignored)
                ▼                                 │
   executor / reviewer sessions                   └──► herdr-core labels (amw.role, amw.name,
   (Herdr TUI panes or Herdr App terminals)            amw.mission, amw.root)
                │                                          │
                ▼                                          ▼
   <project>/<missions_dir>/<date>-<slug>/      Herdr App layout tipunch-native (default;
   mission.md, report.md, review-N.md, AUDIT.md tipunch-mission = fallback): tp-* mods read
                                                the labels and .amw-herdr.json, navigate only
```

| Component | Path | Role |
|---|---|---|
| Pilot rules | `CLAUDE.md` | lifecycle, hand-offs, reserved decisions |
| Reviewer rules | `AGENTS.md` | review format and limits |
| `bin/aw` | `bin/aw` | stdlib-only CLI: registry checks, status point, ack ledger, agent checks, attention, review relay, `herdr` subcommands |
| Watcher | `bin/aw-watch` | optional: inotify → Herdr desktop notification on new artifacts |
| Herdr App layouts | `herdr-app/` | canonical source of the layouts, mods and installer ([details](../herdr-app/README.md)) |
| Registry templates | `*.example.toml` | copied to `*.local.toml` on each machine |

## Where state lives

| State | Location | Writer |
|---|---|---|
| Projects, panes, pilot | `projects.local.toml` | pilot (by hand), `project-init onboard` |
| Missions, steps, criteria, decisions | `missions.local.toml` | pilot (by hand), then `bin/aw check` |
| Handled artifact versions | `state/transitions.local.toml` (append-only) | `bin/aw ack` |
| Review attempts | `state/reviews.local.toml` (append-only) | `bin/aw review-log` |
| Owner attention | `state/attention.local.toml` | `bin/aw attention add`, `bin/aw attention baseline` (at framing) |
| Mission artifacts | project folder, `missions_dir` | executor, reviewer, pilot |
| Window data | `.amw-herdr.json` | `bin/aw` only (after a clean `check` and after `ack`, when content changes) |
| Agent roles in Herdr App | herdr-core terminal labels | `bin/aw herdr pilot / launch / label` |
| Recently closed missions (report access only) | `.amw-herdr.json` → `closed`: the 10 newest done missions (id, project, dir, title, status); lists and counters read `missions` (open) only | `bin/aw` only, with the window data |
| Window UI state (selected mission, seen and notified items, panel sizes) | Herdr App `shared`, mod `localStorage`, `layouts/.state/` | the `tp-*` mods; never business data, never read by `bin/aw` |

## Design choices

| Choice | Reason |
|---|---|
| Native first (Herdr palette, overlays, `files`/`changes` mods, layout options) | build only what Herdr does not offer ([ADR 0016](adr/0016-native-first.md)) |
| The AMW `tp-*` mods only navigate | decisions are answered in the pilot's terminal; no `tp-*` mod writes a registry, a label or a file. Owner-accepted exception (decision S2-D2-CHANGES): the shipped Herdr `changes` mod in the Changes tab can stage and commit in the repository it shows |
| `bin/aw` uses the standard library only | it must run inside the Codex sandbox, without a package cache |
| Registries are local and gitignored | they hold absolute paths, pane and session ids |
| Ledgers are append-only | an artifact version is handled once (`ALREADY_HANDLED`) |
| Roles come from terminal labels, not names or folders | a lone Claude may be a worker; the space folder may not be the project |
| `.amw-herdr.json` is generated, never edited | the window always shows the registry's state |

Rationale and history of these choices: [architecture decision records](adr/README.md).
