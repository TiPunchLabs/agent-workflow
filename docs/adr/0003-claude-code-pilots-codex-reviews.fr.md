# 0003. Claude Code pilote et exécute, Codex relit

🇬🇧 [English](0003-claude-code-pilots-codex-reviews.md) | 🇫🇷 **Français**

- Statut : Acceptée
- Date : 2026-11-14
- Remplace : [0002](0002-codex-pilots.fr.md)

## Contexte

La station fait tourner plusieurs agents de code sur plusieurs projets. Qui cadre et distribue,
qui écrit le code et qui le vérifie détermine l'indépendance de la revue.

## Décision

- Pilote : une session Claude Code `pilotage` dans ce dossier. Elle cadre `mission.md`, découpe,
  distribue, route les revues et tient l'état. Elle ne fait jamais le travail de développement et
  n'écrit jamais de revue.
- Exécutant : une session Claude Code distincte dans le dossier du projet (ou son worktree). Elle
  écrit le code et `report.md`.
- Relecteur : Codex, session `review`, règles dans `AGENTS.md`. Il écrit seulement `review-N.md`
  et ne pilote pas, ne distribue pas, ne parle pas aux autres agents via Herdr.
- Arbitre : le propriétaire, pour les décisions réservées
  ([0007](0007-owner-reserved-decisions-and-review-cap.fr.md)).

## Alternatives envisagées

- Codex comme pilote ([0002](0002-codex-pilots.fr.md)), l'agencement remplacé le 2026-11-14.

## Conséquences

- La revue n'est pas faite par le modèle qui a écrit le code.
- Seul le pilote pilote Herdr. Le relecteur tourne sans réseau ; dans ce mode, le bac à sable
  Linux de Codex refuse le socket unix de Herdr (observé le 2026-11-14), dont le relecteur n'a pas
  besoin.
- Quand Codex est indisponible, une session Claude Code neuve peut relire à sa place
  ([0009](0009-fallback-reviewer-relay.fr.md)).

## Sources

- `AGENTS.md` (révision des rôles datée du 2026-11-14, règles du relecteur).
- Tableau des rôles et introduction de `CLAUDE.md` ; commit `35357f4` (2026-11-14).
- `README.md`, « Using several coding agents » (« so the review is not done by the model that
  wrote the code ») et la note Codex sur le socket Herdr.
