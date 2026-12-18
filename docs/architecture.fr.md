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
   <projet>/<missions_dir>/<date>-<slug>/         layout Herdr App tipunch-native (par défaut ;
   mission.md, report.md, review-N.md, AUDIT.md   tipunch-mission = repli) : les mods tp-* lisent
                                                  les labels et .amw-herdr.json, naviguent seulement
```

| Composant | Chemin | Rôle |
|---|---|---|
| Règles du pilote | `CLAUDE.md` | cycle de vie, passations, décisions réservées |
| Règles du reviewer | `AGENTS.md` | format et limites de la revue |
| `bin/aw` | `bin/aw` | CLI en bibliothèque standard seule : contrôle des registres, point, registre des acks, vérification d'agent, attention, relais de revue, sous-commandes `herdr` |
| Veilleur | `bin/aw-watch` | optionnel : inotify → notification bureau Herdr sur nouvel artefact |
| Layouts Herdr App | `herdr-app/` | source canonique des layouts, des mods et de l'installeur ([détails](../herdr-app/README.fr.md)) |
| Modèles de registres | `*.example.toml` | copiés en `*.local.toml` sur chaque machine |

## Où vit l'état

| État | Emplacement | Écrit par |
|---|---|---|
| Projets, panneaux, pilote | `projects.local.toml` | pilote (à la main), `project-init onboard` |
| Missions, étapes, critères, décisions | `missions.local.toml` | pilote (à la main), puis `bin/aw check` |
| Versions d'artefacts traitées | `state/transitions.local.toml` (ajout seul) | `bin/aw ack` |
| Tentatives de revue | `state/reviews.local.toml` (ajout seul) | `bin/aw review-log` |
| Attention du propriétaire | `state/attention.local.toml` | `bin/aw attention add`, `bin/aw attention baseline` (au cadrage) |
| Artefacts de mission | dossier du projet, `missions_dir` | exécuteur, reviewer, pilote |
| Données de la fenêtre | `.amw-herdr.json` | `bin/aw` seulement (après un `check` propre et après `ack`, si le contenu change) |
| Rôles des agents dans Herdr App | labels des terminaux herdr-core | `bin/aw herdr pilot / launch / label` |
| Missions récemment closes (accès au rapport seulement) | `.amw-herdr.json` → `closed` : les 10 missions `done` les plus récentes (id, projet, dossier, titre, statut) ; listes et compteurs ne lisent que `missions` (ouvertes) | `bin/aw` seul, avec les données de la fenêtre |
| État d'interface de la fenêtre (mission sélectionnée, éléments vus et notifiés, tailles des panneaux) | `shared` de Herdr App, `localStorage` des mods, `layouts/.state/` | les mods `tp-*` ; jamais une donnée métier, jamais lu par `bin/aw` |

## Choix de conception

| Choix | Raison |
|---|---|
| Natif d'abord (palette Herdr, overlays, mods `files`/`changes`, options de layout) | ne construire que ce que Herdr n'offre pas ([ADR 0016](adr/0016-native-first.fr.md)) |
| Les mods AMW `tp-*` ne font que naviguer | les décisions se répondent dans le terminal du pilote ; aucun mod `tp-*` n'écrit un registre, un label ou un fichier. Exception acceptée par le propriétaire (décision S2-D2-CHANGES) : le mod Herdr livré `changes`, dans l'onglet Changes, peut indexer et commiter dans le dépôt qu'il montre |
| `bin/aw` n'utilise que la bibliothèque standard | il doit tourner dans la sandbox Codex, sans cache de paquets |
| Registres locaux et ignorés par git | ils contiennent chemins absolus, ids de panneaux et de sessions |
| Registres d'événements en ajout seul | une version d'artefact n'est traitée qu'une fois (`ALREADY_HANDLED`) |
| Les rôles viennent des labels de terminal, pas des noms ni des dossiers | un Claude seul peut être un worker ; le dossier du space peut ne pas être le projet |
| `.amw-herdr.json` est généré, jamais édité | la fenêtre montre toujours l'état du registre |

Justification et historique de ces choix : [décisions d'architecture](adr/README.fr.md).
