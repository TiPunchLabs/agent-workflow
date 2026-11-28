# Développement

🇬🇧 [English](development.md) | 🇫🇷 **Français**

## Prérequis

Python ≥ 3.11 (bibliothèque standard seule pour `bin/aw`), Node (tests des mods), uv,
pre-commit, Herdr App pour la fenêtre. Aucun secret nécessaire : voir [`../.env.example`](../.env.example).

## Tests

```bash
uv run --with pytest python -m pytest -q tests/   # bin/aw (faux hc / herdr-app)
node --test tests/                                # herdr-app/shared/amw.js
bin/aw check                                      # registres ; republie aussi .amw-herdr.json
```

## Lint et formatage

```bash
uv tool run ruff check bin/aw tests/
uv tool run ruff format --check bin/aw tests/     # configuration : ruff.toml (longueur 100)
shellcheck herdr-app/install.sh bin/aw-watch
```

## Pre-commit

`.pre-commit-config.yaml` est versionné ; installer le hook git une fois par clone :

```bash
pre-commit install                # active les hooks au commit (fichiers indexés seulement)
pre-commit run --all-files        # le premier passage reformate bin/aw, tests/test_aw_herdr.py et
                                  # herdr-app/install.sh : le faire dans un commit à part
```

Secrets : le hook `gitleaks` bloque un commit dont le diff indexé contient un secret. Pour un
scan complet de l'historique et de l'arbre de travail :

```bash
gitleaks git --redact . && gitleaks dir --redact .   # gitleaks dans le PATH
```

`evidence/`, `sandbox/`, `state/` et la licence de police embarquée sont exclus.

## Layout Herdr App

```bash
herdr-app/install.sh            # vérifie chaque mod, copie ce qui a changé, sauvegarde le reste
herdr-app/install.sh --check    # rapport d'écart seulement
```

`herdr-app check` valide un mod sans l'afficher avec de vraies données : après une modification,
confirmer dans la fenêtre réelle (`herdr-app shot`). Détails : [`../herdr-app/README.fr.md`](../herdr-app/README.fr.md).

## Travailler sur ce dépôt avec le pilote

Le checkout principal contient les registres locaux du pilote. Les exécuteurs travaillent dans
`../agent-workflow-worktrees/<slug>` et lancent leur `bin/aw` sur les registres principaux avec
`AW_ROOT=<checkout principal>`.
