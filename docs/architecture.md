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
   mission.md, report.md, reviews/, AUDIT.md    tipunch-mission = fallback): tp-* mods read
                                                the labels and .amw-herdr.json, navigate only
```

| Component | Path | Role |
|---|---|---|
| Pilot rules | `CLAUDE.md` | direct session or mission, review by risk, mandate and reserved decisions |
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
| Owner attention | `state/attention.local.toml` | historical, optional: `bin/aw attention add`, `bin/aw attention baseline` |
| Mission artifacts | project folder, `missions_dir` | executor, reviewer, pilot |
| Window data | `.amw-herdr.json` | `bin/aw` only (after a clean `check` and after `ack`, when content changes) |
| Agent roles in Herdr App | herdr-core terminal labels | `bin/aw herdr pilot / launch / label` |
| Recently closed missions (report access only) | `.amw-herdr.json` → `closed`: the 10 newest done missions (id, project, dir, title, status); lists and counters read `missions` (open) only | `bin/aw` only, with the window data |
| Window UI state (selected mission, seen and notified items, panel sizes) | Herdr App `shared`, mod `localStorage`, `layouts/.state/` | the `tp-*` mods; never business data, never read by `bin/aw` |

## A project procedure that starts Codex itself

Some projects keep a `workflow_doc` that starts Codex in its own pane and expects
`<mission>/review-N.md`. Keep its other steps (snapshot, clean environment, verdict checks) and
change three:

1. **Brief and prompt**: the output path is `/tmp/codex-review/<mission slug>-review-N.md`.
2. **Start**: replace the procedure's Codex arguments with those of `bin/aw`, from this folder:

   ```bash
   mkdir -p -m 700 /tmp/codex-review
   mapfile -t A < <(bin/aw herdr launch review --role reviewer --mission <id> --dry-run -- -C "$W" \
     | jq -r '.["tab.new"].argv[1:][]') && [ "${#A[@]}" -gt 0 ] || { echo "STOP: no arguments" >&2; exit 1; }
   herdr agent start <name> --kind codex --pane "$P" -- "${A[@]}"
   ```

3. **After the review**, before the procedure's own checks, copy it unchanged:
   `cp -n "$OUT" "$M/review-N.md" && cmp "$OUT" "$M/review-N.md"`.

The reviewer never gets write access to the mission folder: Codex 0.180.0 cannot grant one file, only
a folder. Use a new session for each review.

## Design choices

| Choice | Reason |
|---|---|
| Native first (Herdr palette, overlays, `files`/`changes` mods, layout options) | build only what Herdr does not offer ([ADR 0016](adr/0016-native-first.md)) |
| The AMW `tp-*` mods only navigate | decisions are answered in the pilot's terminal; no `tp-*` mod writes a registry, a label or a file. Owner-accepted exception (decision S2-D2-CHANGES): the shipped Herdr `changes` mod in the Changes tab can stage and commit in the repository it shows |
| `bin/aw` uses the standard library only | it must run inside the Codex sandbox, without a package cache |
| Registries are local and gitignored | they hold absolute paths, pane and session ids |
| A Codex reviewer writes only `<mission>/reviews/` and its scratch | the sources, criteria and evidence it judges stay out of its reach ([ADR 0018](adr/0018-codex-reviewer-permissions.md)) |
| Ledgers are append-only | an artifact version is handled once (`ALREADY_HANDLED`) |
| Roles come from terminal labels, not names or folders | a lone Claude may be a worker; the space folder may not be the project |
| `.amw-herdr.json` is generated, never edited | the window always shows the registry's state |

Rationale and history of these choices: [architecture decision records](adr/README.md).
