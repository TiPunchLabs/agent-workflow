# agent-workflow — pilot station

Owner ↔ **Claude Code `pilotage`** (Herdr, this folder; rules `CLAUDE.md`) → executor
(separate Claude Code session in the project folder) → **Codex `review`** (rules
`AGENTS.md`) → artifacts in each project's `docs/missions/<id>/`.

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
