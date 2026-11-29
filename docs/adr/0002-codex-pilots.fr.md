# 0002. Codex pilote les missions

🇬🇧 [English](0002-codex-pilots.md) | 🇫🇷 **Français**

- Statut : Remplacée par [0003](0003-claude-code-pilots-codex-reviews.fr.md)
- Date : non consignée dans un fichier versionné ; remplacée le 2026-11-14

## Contexte

Dans le premier agencement de la station, une session Codex était le pilote, et `bin/aw` a été
écrit comme son outil.

## Décision

Codex pilote. Les seules traces versionnées sont la docstring de `bin/aw` du premier commit,
« helper for the Codex pilot pane », et la mention dans `AGENTS.md` que les rôles ont été révisés
le 2026-11-14.

## Conséquences

- Les rôles ont été révisés le 2026-11-14, avant le premier commit ; cette décision n'apparaît
  jamais comme règle dans un `CLAUDE.md` ou un `AGENTS.md` versionné.
- La docstring de `bin/aw` a gardé l'ancienne formulation jusqu'au commit `69068c3` (2026-11-28).

## Sources

- `AGENTS.md` : « Roles were revised on 2026-11-14: Claude Code `pilotage` pilots …, Codex reviews. »
- Commit `35357f4` (2026-11-14), docstring de `bin/aw` : « helper for the Codex pilot pane ».
- Commit `69068c3` (2026-11-28) : docstring changée en « helper for the Claude Code pilot ».
