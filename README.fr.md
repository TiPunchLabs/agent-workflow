# agent-workflow — poste de pilotage

🇬🇧 [English](README.md) | 🇫🇷 **Français**

Une petite salle de contrôle, entièrement fondée sur des fichiers, pour faire travailler
**plusieurs agents de code IA sur plusieurs projets en même temps**, tout en réservant
l'attention du propriétaire aux décisions qui comptent. Elle s'appuie sur
[Herdr](https://herdr.dev) (gestionnaire de workspaces terminal pour agents de code IA),
[Claude Code](https://code.claude.com/docs/fr/overview) et
[Codex CLI](https://github.com/openai/codex).

## Pourquoi

Piloter des agents de code à la main, c'est copier des prompts d'un terminal à l'autre,
relire de longs journaux et se souvenir de qui travaille sur quoi. Ce poste en fait une
boucle de mission reproductible :

- un agent **pilote** cadre chaque mission, la découpe en étapes vérifiables, les
  distribue et oriente les revues ;
- chaque étape est réalisée par un agent **exécutant** distinct, dans le dossier du projet ;
- un agent **relecteur** indépendant (un autre modèle) vérifie le résultat de façon
  critique ;
- le **propriétaire** ne prend que les décisions réservées (périmètre, fusion,
  publication, cycles de revue supplémentaires) et demande un point en une phrase.

Tout ce qu'il faut pour reprendre vit dans des fichiers simples (registres TOML +
artefacts Markdown) : un agent redémarré, ou un autre, reprend là où le précédent s'est
arrêté. Un objectif est mesuré : le temps actif du propriétaire par mission reste ≤ 20 %
du temps qu'il passerait sans le workflow (`bin/aw attention summary`).

## Fonctionnement

```
 Propriétaire ── « Fais-moi le point » / « Reprends la mission <id> » ──┐
                                                                        ▼
 ┌──────────────────── Session Herdr (persistante, détachable) ─────────────────────┐
 │  PILOTAGE — Claude  (ce dossier ; règles : CLAUDE.md)                            │
 │     │ rédige mission.md, distribue, oriente les revues, enregistre l'état        │
 │     ├──► EXÉCUTION — <projet>    Claude Code dans le dossier du projet           │
 │     │        écrit le code + report.md (Verdict:, Version: <sha>)                │
 │     ├──► REVUE — Codex           relecteur indépendant (règles : AGENTS.md)      │
 │     │        écrit review-N.md (VERDICT:, constats, tableau des CA)              │
 │     └──► REVUE SECOURS — Claude  relecteur de secours si Codex est indisponible  │
 │  Onglet NOTIFICATIONS : bin/aw-watch → notification Herdr à chaque artefact      │
 └──────────────────────────────────────────────────────────────────────────────────┘
        │ pointeurs + état de reprise              │ artefacts
        ▼                                          ▼
 projects.local.toml / missions.local.toml   <projet>/docs/missions/<date>-<slug>/
 state/*.local.toml (journaux en ajout seul) mission.md, report.md, review-N.md
```

| Rôle | Qui | Écrit |
|---|---|---|
| Pilote | session Claude Code `pilotage`, démarrée dans ce dossier | `mission.md`, registres, décisions |
| Exécutant | une session Claude Code **distincte** dans le dossier du projet | code, `report.md` |
| Relecteur | session Codex `review` (secours : une session Claude Code neuve `review-claude`) | `review-N.md` uniquement |
| Arbitre | le propriétaire | décisions réservées (périmètre, fusion, publication, cycles au-delà du plafond) |

Règles complètes du pilote : [`CLAUDE.fr.md`](CLAUDE.fr.md) (original : [`CLAUDE.md`](CLAUDE.md)).
Règles du relecteur et règles communes : [`AGENTS.fr.md`](AGENTS.fr.md) (original : [`AGENTS.md`](AGENTS.md)).

## Fenêtre Herdr App (par défaut)

Depuis le 2026-11-28, le pilote tourne dans **Herdr App** avec le layout `tipunch-mission`
([`herdr-app/`](herdr-app/README.fr.md)) : une seule fenêtre montre qui pilote, quels workers et
relecteurs travaillent sur quelle mission, la décision en attente, les critères d'acceptation et
le journal de mission. Les panneaux ne lisent que ce que le workflow écrit : les labels de
terminal herdr-core posés par `bin/aw herdr …` et `.amw-herdr.json`, généré par
`bin/aw check` / `bin/aw ack`.

```bash
herdr-app/install.sh                          # installer ou mettre à jour le layout et ses mods
bin/aw herdr pilot                            # dans le terminal du pilote : enregistre l'unique pilote
bin/aw herdr focus <id mission>               # mission affichée par les panneaux
bin/aw herdr launch <nom> --role worker --mission <id> --subject "<2-4 mots>"
bin/aw herdr launch review --role reviewer --mission <id> --subject "<2-4 mots>"
bin/aw herdr close <nom>                      # ferme l'onglet propre d'un worker ou relecteur
bin/aw herdr status                           # qui est qui
```

Dans Herdr App, on lit un agent avec `hc read <t>` et on lui écrit avec `hc send <t> "<texte>"`.
`hc send` encapsule le texte dans `<hc from=…>` : une commande slash (p. ex. `/new` avant chaque
brief Codex) se tape avec `hc keys <t> / n e w` puis `enter`. Herdr TUI (section suivante) reste
disponible en repli. Règles complètes : [`CLAUDE.fr.md`](CLAUDE.fr.md) §4c.

## Fonctionnalités de Herdr utilisées

[Herdr](https://herdr.dev) ([sources](https://github.com/herdrdev/herdr),
[guide pour agents](https://herdr.dev/agent-guide.md)) maintient les agents dans des
terminaux persistants et les expose via une CLI / une API socket. Le pilote s'en sert à
la place du copier-coller :

| Besoin | Commande Herdr utilisée |
|---|---|
| Session persistante, détacher/rattacher depuis n'importe quel terminal | `herdr` |
| Un workspace par domaine, avec onglets et panes | `herdr workspace …`, `herdr tab create`, `herdr pane split --cwd <chemin>` |
| Libellés visibles dans la bordure des panes et la barre latérale | `herdr pane rename <pane> "<libellé>"` |
| Démarrer un agent nommé d'un type donné dans un pane | `herdr agent start <nom> --kind claude\|codex --pane <id> -- <args>` |
| Savoir si un agent est `idle`, `working`, `blocked` ou `done` avant d'envoyer quoi que ce soit | `herdr agent get <nom>` (encapsulé par `bin/aw agent-check`) |
| Envoyer un prompt à un agent | `herdr agent prompt <nom> "<texte>"` |
| Lire ce qu'affiche un agent (p. ex. une demande de permission) | `herdr agent read <nom> --source visible\|recent-unwrapped` |
| Notification bureau quand un artefact est écrit | `herdr notification show` (utilisé par `bin/aw-watch`) |
| Worktrees git pour les étapes parallèles | `herdr worktree …` |

Règles de sécurité appliquées en plus : le pilote ne répond jamais lui-même à une
demande de confiance, de permission, de hooks ou de sandbox, ne renvoie jamais un prompt à
l'aveugle après un délai dépassé, et ne ferme que les panes qu'il a créés.

## Utiliser plusieurs agents de code

- **Modèles différents, rôles différents.** Claude Code pilote et exécute ; Codex
  relit, pour que la revue ne soit pas faite par le modèle qui a écrit le code.
- **Plusieurs exécutants en parallèle.** Un pane exécutant par mission ou par étape,
  chacun dans le dossier de son projet, ou dans son propre worktree git quand plusieurs
  étapes touchent le même dépôt. Des étapes ne tournent en parallèle que si leurs fichiers
  et leurs effets sont isolés.
- **Relecteur de secours.** Si Codex atteint sa limite d'usage (`bin/aw codex-signal` →
  `QUOTA_EXHAUSTED`), le pilote peut confier la revue à une session Claude Code neuve, puis
  revient à Codex dès qu'il est disponible. `bin/aw review-status` empêche deux revues du
  même cycle et du même commit.
- **Autres types d'agents.** Herdr sait démarrer de nombreuses CLI d'agents (`--kind`,
  voir la [documentation Herdr](https://herdr.dev)) ; `bin/aw agent-check` ne valide pour
  l'instant que `claude` et `codex`.
- **Pas de travail en double.** `bin/aw ack` enregistre chaque artefact traité par son
  sha256 ; un artefact déjà traité renvoie `ALREADY_HANDLED` et n'est plus jamais relu ni
  relancé.

## Démarrage rapide

Prérequis : Linux, Python ≥ 3.11 (bibliothèque standard uniquement), [Herdr](https://herdr.dev)
(Herdr App avec `herdr-app` et `hc` ; la TUI `herdr` en repli),
[Claude Code](https://code.claude.com/docs/fr/overview), [Codex CLI](https://github.com/openai/codex),
`jq`, et `inotifywait` (paquet `inotify-tools`) pour les notifications. Développement (tests,
lint, hooks) : Node, uv et pre-commit, voir [`docs/development.fr.md`](docs/development.fr.md).

```bash
# 1. Cloner et créer les registres locaux à partir des modèles
git clone https://github.com/TiPunchLabs/agent-workflow.git && cd agent-workflow
cp projects.example.toml projects.local.toml        # remplacer chaque /path/to/... par un chemin absolu
cp missions.example.toml missions.local.toml        # ou ne garder que : schema = 1
cp state/attention.example.toml state/attention.local.toml
bin/aw check                                         # doit afficher OK

# 2a. Herdr App (par défaut) : installer le layout, ouvrir un terminal dans ce dossier, y démarrer
#     Claude Code avec les start_args de [pilot], puis l'enregistrer comme pilote
herdr-app/install.sh && herdr-app do layout.switch --name tipunch-mission
bin/aw herdr pilot

# 2b. Herdr TUI (repli) : créer un workspace pour le poste, démarrer le pilote dans un pane ouvert dans ce dossier
herdr
herdr agent start pilotage --kind claude --pane "$HERDR_PANE_ID" -- \
  --permission-mode acceptEdits --allowedTools "Bash(bin/aw:*)" "Bash(herdr:*)" "Bash(git -C:*)" "Bash(jq:*)"
herdr pane rename "$HERDR_PANE_ID" "PILOTAGE — Claude"
```

3. Dans le pane du pilote, enregistrer un projet dans `projects.local.toml` (ou le
   demander au pilote), puis dire « Nouvelle mission sur <projet> : … ». Le pilote parle
   français au propriétaire (réglable dans `CLAUDE.md`) ; les artefacts sont en anglais.
4. Demander « Fais-moi le point » chaque fois que vous voulez voir les décisions en attente.

## Usage quotidien

Dans le pane `pilotage` :
- **« Fais-moi le point »** — lecture seule : décisions regroupées + une ligne par mission active.
- **« Reprends la mission <id> »** — enchaîne les étapes déjà autorisées (corrections,
  revues) et s'arrête aux décisions du propriétaire.
- Nouvelle idée : « Nouvelle mission sur <projet> : … ».

Retrouver le pilote d'un coup d'œil : `herdr agent focus pilotage`. Libellés des panes
(workspace `w2D`) : `PILOTAGE — Claude`, `REVUE — Codex`, `REVUE SECOURS — Claude` (temporaire),
`EXÉCUTION — <projet>` (temporaire), `NOTIFICATIONS` (onglet `Notifications`). Les libellés
s'affichent dans la bordure de chaque pane et dans la barre latérale de Herdr (workspaces,
onglets, agents et leurs états) ; `config.toml` ne définit aucun raccourci personnalisé, la barre
latérale utilise donc les raccourcis par défaut de Herdr (voir l'aide des raccourcis dans la
TUI). Aucune configuration globale n'a été modifiée pour les libellés.

## Détails d'installation

Les registres sont propres à la machine et ignorés par git ; les modèles versionnés
documentent leur schéma :

| Modèle | Copier vers | Contenu |
|---|---|---|
| `projects.example.toml` | `projects.local.toml` | pilote, relecteurs, projets, panes Herdr |
| `missions.example.toml` | `missions.local.toml` | missions, étapes, décisions, état de reprise |
| `state/attention.example.toml` | `state/attention.local.toml` | minutes du propriétaire et références |

`bin/aw` ne développe ni `~` ni les variables d'environnement : utiliser des chemins absolus.
`state/transitions.local.toml` et `state/reviews.local.toml` sont créés par `bin/aw ack` et
`bin/aw review-log`. Les preuves d'installation (`report.md`, `review.md`, `evidence/`) restent
en local et ne sont pas versionnées.

## (Re)démarrage

Herdr App : démarrer Claude Code dans un terminal ouvert dans ce dossier, y lancer
`bin/aw herdr pilot`, puis `bin/aw herdr launch review --role reviewer --mission <id> --subject "<2-4 mots>"`
quand une revue est due (argv issus de `projects.local.toml`). Tant que `bin/aw herdr pilot`
n'a pas tourné, les panneaux affichent « Pilote · 0 ».

Herdr TUI (repli), depuis un pane shell ouvert dans ce dossier, dans le workspace `agent-workflow` :

```bash
# Pilote (start_args issus de projects.local.toml [pilot])
herdr agent start pilotage --kind claude --pane "$HERDR_PANE_ID" -- \
  --permission-mode acceptEdits --allowedTools "Bash(bin/aw:*)" "Bash(herdr:*)" "Bash(git -C:*)" "Bash(jq:*)"
herdr pane rename "$HERDR_PANE_ID" "PILOTAGE — Claude"
# Relecteur (dans un autre pane shell)
herdr agent start review --kind codex --pane "$HERDR_PANE_ID" -- \
  -C "$PWD" \
  --sandbox workspace-write --ask-for-approval on-request \
  -c sandbox_workspace_write.network_access=false -c check_for_update_on_startup=false
herdr pane rename "$HERDR_PANE_ID" "REVUE — Codex"
```

Note Codex : réseau coupé, le sandbox Linux de Codex refuse le socket unix de Herdr
(`Operation not permitted`, observé le 2026-11-14). Un relecteur n'a pas besoin de Herdr ;
seul le pilote pilote Herdr, depuis Claude Code.

L'état survit à un redémarrage : tout est dans `missions.local.toml` et `state/`.

## Notifications (optionnel)

```bash
# Onglet dédié, hors de la vue principale ; une seule instance (contrôle : pgrep -c inotifywait → 1)
P=$(herdr tab create --workspace w2D --label Notifications --cwd "$PWD" --no-focus | jq -er .result.root_pane.pane_id)
herdr pane rename "$P" NOTIFICATIONS
herdr pane run "$P" bin/aw-watch   # notification Herdr à chaque nouveau report.md / review*.md
```

## Vérifications

```bash
bin/aw check                 # registres + chemins
bin/aw point                 # ce que le pilote rapporterait
bin/aw attention summary     # minutes du propriétaire vs référence
bin/aw herdr status          # rôles Herdr App (exit 1 sauf un unique pilote vivant)
herdr-app/install.sh --check # layout installé vs herdr-app/
```

Tests, lint, pre-commit et gitleaks : [`docs/development.fr.md`](docs/development.fr.md).

## Organisation du dépôt

| Chemin | Versionné | Rôle |
|---|---|---|
| `CLAUDE.md` | oui | règles du pilote |
| `AGENTS.md` | oui | règles du relecteur et règles communes |
| `*.fr.md` | oui | versions françaises de chaque doc ci-dessus (l'anglais fait foi) |
| `bin/aw` | oui | contrôle des registres, point d'étape, journal des ack, contrôle des agents, attention, relais de revue, câblage Herdr App (`herdr`) |
| `bin/review-tools/` | oui | enveloppes pré-autorisées du relecteur Codex (pytest, docker, trash) et modèle de ses règles Codex |
| `herdr-app/` | oui | layout Herdr App `tipunch-mission`, mods `tp-*`, `install.sh` |
| `docs/` | oui | notes d'architecture et de développement |
| `docs/adr/` | oui | décisions d'architecture : pourquoi la station est construite ainsi ([index](docs/adr/README.fr.md)) |
| `tests/` | oui | tests de `bin/aw herdr` (pytest) et de `herdr-app/shared/amw.js` (node) |
| `.pre-commit-config.yaml`, `ruff.toml` | oui | hooks (lint, format, gitleaks) et réglages ruff |
| `.env.example` | oui | surcharges d'environnement optionnelles (`AW_ROOT`, `HERDR_APP_HOME`) |
| `bin/aw-watch` | oui | surveillance inotify → notifications Herdr |
| `*.example.toml`, `state/attention.example.toml` | oui | modèles de registres |
| `*.local.toml`, `state/*.local.toml` | non | registres et journaux propres à la machine |
| `report.md`, `review.md`, `evidence/` | non | preuves d'installation locales |
| `.amw-herdr.json` | non | données des panneaux Herdr App générées par `bin/aw` |

## Licence

[MIT](LICENSE) © TiPunchLabs
