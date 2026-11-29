# Architecture

🇬🇧 [English](architecture.md) | 🇫🇷 **Français**

## Composants

```
 propriétaire ──► pilote (Claude Code, ce dossier) ──► bin/aw ──► registres (*.local.toml, state/)
                    │                                    │
                    │ passation                          ├──► .amw-herdr.json (généré, ignoré par git)
                    ▼                                    │
   sessions exécuteur / reviewer                         └──► labels herdr-core (amw.role, amw.name,
   (panneaux Herdr TUI ou terminaux Herdr App)                amw.mission, amw.root)
                    │                                              │
                    ▼                                              ▼
   <projet>/<missions_dir>/<date>-<slug>/         layout Herdr App tipunch-mission
   mission.md, report.md, review-N.md, AUDIT.md   (mods tp-team, tp-decision, tp-evidence)
```

| Composant | Chemin | Rôle |
|---|---|---|
| Règles du pilote | `CLAUDE.md` | cycle de vie, passations, décisions réservées |
| Règles du reviewer | `AGENTS.md` | format et limites de la revue |
| `bin/aw` | `bin/aw` | CLI en bibliothèque standard seule : contrôle des registres, point, registre des acks, vérification d'agent, attention, relais de revue, sous-commandes `herdr` |
| Veilleur | `bin/aw-watch` | inotify → notification Herdr sur nouvel artefact |
| Layout Herdr App | `herdr-app/` | source canonique du layout, des mods et de l'installeur |
| Modèles de registres | `*.example.toml` | copiés en `*.local.toml` sur chaque machine |

## Où vit l'état

| État | Emplacement | Écrit par |
|---|---|---|
| Projets, panneaux, pilote | `projects.local.toml` | pilote (à la main), `project-init onboard` |
| Missions, étapes, critères, décisions | `missions.local.toml` | pilote (à la main), puis `bin/aw check` |
| Versions d'artefacts traitées | `state/transitions.local.toml` (ajout seul) | `bin/aw ack` |
| Tentatives de revue | `state/reviews.local.toml` (ajout seul) | `bin/aw review-log` |
| Attention du propriétaire | `state/attention.local.toml` | `bin/aw attention add` |
| Artefacts de mission | dossier du projet, `missions_dir` | exécuteur, reviewer, pilote |
| Données de la fenêtre | `.amw-herdr.json` | `bin/aw` seulement (après un `check` propre et après `ack`, si le contenu change) |
| Rôles des agents dans Herdr App | labels des terminaux herdr-core | `bin/aw herdr pilot / launch / label` |

## Choix de conception

| Choix | Raison |
|---|---|
| `bin/aw` n'utilise que la bibliothèque standard | il doit tourner dans la sandbox Codex, sans cache de paquets |
| Registres locaux et ignorés par git | ils contiennent chemins absolus, ids de panneaux et de sessions |
| Registres d'événements en ajout seul | une version d'artefact n'est traitée qu'une fois (`ALREADY_HANDLED`) |
| Les rôles viennent des labels de terminal, pas des noms ni des dossiers | un Claude seul peut être un worker ; le dossier du space peut ne pas être le projet |
| `.amw-herdr.json` est généré, jamais édité | la fenêtre montre toujours l'état du registre |

Justification et historique de ces choix : [décisions d'architecture](adr/README.fr.md).
