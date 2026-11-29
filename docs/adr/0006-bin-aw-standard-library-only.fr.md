# 0006. `bin/aw` n'utilise que la bibliothèque standard Python

🇬🇧 [English](0006-bin-aw-standard-library-only.md) | 🇫🇷 **Français**

- Statut : Acceptée
- Date : 2026-11-14 (premier commit qui l'enregistre)

## Contexte

`bin/aw` est l'outil que tous les rôles lancent : contrôle des registres, point, registre des
acks, vérification d'agent, attention, relais de revue. Il doit aussi tourner dans le bac à sable
Codex, qui n'a pas de cache de paquets.

## Décision

`bin/aw` n'importe que la bibliothèque standard Python (Python ≥ 3.11, `tomllib` pour les
registres). Les outils de développement (pytest, ruff) passent par `uv`, hors du script.

## Conséquences

- Aucun paquet Python tiers à installer pour `bin/aw` : Python ≥ 3.11 est son seul prérequis
  Python. Les sous-commandes qui pilotent Herdr exigent toujours la CLI correspondante installée
  (`herdr`, `hc`, `herdr-app`).
- Une nouvelle fonction de `bin/aw` ne peut pas tirer de paquet tiers ; tests et lint restent hors
  du script.

## Sources

- Docstring de `bin/aw` : « Stdlib only, so it runs inside the Codex sandbox without a package
  cache. » (depuis le commit `35357f4`, 2026-11-14).
- `docs/architecture.md`, « Design choices » (ajouté par `05da17b`, 2026-11-28).
- Prérequis de `docs/development.md` et `README.md`.
