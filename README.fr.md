# agent-workflow — poste de pilotage

🇬🇧 [English](README.md) | 🇫🇷 **Français**

Une petite salle de contrôle, entièrement fondée sur des fichiers, pour faire travailler
**plusieurs agents de code IA sur plusieurs projets en même temps**, tout en réservant
l'attention du propriétaire aux décisions qui comptent. Elle s'appuie sur
[Herdr](https://herdr.dev) (gestionnaire de workspaces terminal pour agents de code IA),
[Claude Code](https://code.claude.com/docs/fr/overview) et
[Codex CLI](https://github.com/openai/codex).

![Herdr App avec la mise en page d'Agent Mission Workflow en Papier sombre, sur des données de test : en haut le mot-symbole AMW, le contrôle orange ATTENTION · 6 et les compteurs de missions ; à gauche 04 — MISSIONS (missions de trois projets de démonstration, atelier-nord, carnet-ile et phare-sud, la sélectionnée en surbrillance) et 01 — ÉQUIPE (pilote, un exécutant, un relecteur) ; au centre le terminal du pilote ; à droite 05 — CONTEXTE, les onglets Validation, Files, Changes et Report, et 03 — VALIDATION avec les critères de chaque mission](docs/assets/amw-herdr-app.png)

## Pourquoi

Piloter des agents de code à la main, c'est copier des prompts d'un terminal à l'autre,
relire de longs journaux et se souvenir de qui travaille sur quoi. Ce poste en fait une
boucle de mission reproductible :

- un agent **pilote** choisit l'organisation utile la plus légère : il ouvre une session
  Claude Code ordinaire et se retire, ou mène une mission dont le formalisme suit le besoin ;
- dans une mission, un **exécutant** fait le travail dans le dossier du projet : une session
  Claude Code distincte, ou un sous-agent natif du pilote pour une tâche courte ;
- quand une erreur serait grave, cachée ou irréversible, un agent **relecteur** indépendant (un
  autre modèle) vérifie le résultat de façon critique ;
- le **propriétaire** donne un mandat qui peut couvrir plusieurs actions, garde les décisions
  réservées (périmètre, opérations irréversibles, production, cycles de revue supplémentaires)
  et demande un point en une phrase.

Démarrer vous-même une session Claude Code, sans le pilote, reste une façon normale de
travailler.

Tout ce qu'il faut pour reprendre vit dans des fichiers simples (registres TOML +
artefacts Markdown) : un agent redémarré, ou un autre, reprend là où le précédent s'est
arrêté. Le propriétaire n'est sollicité que pour faire avancer le travail, prendre une
décision ou le débloquer.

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
 │     │        écrit reviews/review-N.md (VERDICT:, constats, CA)                  │
 │     └──► REVUE SECOURS — Claude  relecteur de secours si Codex est indisponible  │
 │  Onglet NOTIFICATIONS : bin/aw-watch → notification Herdr à chaque artefact      │
 └──────────────────────────────────────────────────────────────────────────────────┘
        │ pointeurs + état de reprise              │ artefacts
        ▼                                          ▼
 projects.local.toml / missions.local.toml   <projet>/docs/missions/<date>-<slug>/
 state/*.local.toml (journaux en ajout seul) mission.md, report.md, reviews/review-N.md
```

| Rôle | Qui | Écrit |
|---|---|---|
| Pilote | session Claude Code `pilotage`, démarrée dans ce dossier | `mission.md`, registres, décisions |
| Exécutant | une session Claude Code **distincte** dans le dossier du projet, ou un sous-agent natif pour une tâche courte | code, `report.md` quand il en faut un |
| Relecteur | session Codex `review` (secours : une session Claude Code neuve `review-claude`) | `reviews/review-N.md` uniquement |
| Arbitre | le propriétaire | le mandat et les décisions réservées (périmètre, opérations irréversibles, production, cycles au-delà du plafond) |

Dans une mission, une session distincte d'exécutant ou de relecteur Claude Code prévient le pilote quand son `report.md` /
`review-N.md` est final, ou quand il est bloqué : une ligne `REPORT READY …`, `REVIEW READY …` ou
`BLOCKED …` envoyée avec `hc send`. Pour Codex, le pilote surveille le fichier de revue ; si le brief
demande un signal, Codex utilise l'enveloppe pré-autorisée `aw-review-signal`, jamais `hc send`
(installée depuis `bin/review-tools/` dans `~/.local/libexec/agent-workflow/`
hors des racines inscriptibles du relecteur, sans demande d'autorisation). `bin/aw-watch` reste une
notification bureau optionnelle.

Règles complètes du pilote : [`CLAUDE.fr.md`](CLAUDE.fr.md) (original : [`CLAUDE.md`](CLAUDE.md)).
Règles du relecteur et règles communes : [`AGENTS.fr.md`](AGENTS.fr.md) (original : [`AGENTS.md`](AGENTS.md)).

## Fenêtre Herdr App (par défaut)

Depuis le 2026-11-28, le pilote tourne dans **Herdr App** ([`herdr-app/`](herdr-app/README.fr.md)).
Depuis le 2026-12-04, son layout est `tipunch-native` : en-tête avec le compteur `ATTENTION · N`,
centre d'attention, liste des missions, onglets de contexte (Validation, Files, Changes, Report),
entrées `AMW:` dans la palette de commandes et overlay de statistiques. `tipunch-mission`, le
layout précédent, reste installé comme repli. Une seule fenêtre montre qui pilote, quels workers
et relecteurs travaillent sur quelle mission, ce qui attend le propriétaire et les critères
d'acceptation.
Les panneaux ne lisent que ce que le workflow écrit : les labels de
terminal herdr-core posés par `bin/aw herdr …` et `.amw-herdr.json`, généré par
`bin/aw check` / `bin/aw ack`.

```bash
herdr-app/install.sh                          # installer ou mettre à jour le layout et ses mods
bin/aw herdr pilot                            # dans le terminal du pilote : enregistre l'unique pilote
bin/aw herdr focus <id mission>               # mission affichée par les panneaux
bin/aw herdr launch <nom> --role worker --mission <id> --model <modèle> --subject "<2-4 mots>"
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

Guide pas à pas, avec les commandes testées et leur sortie attendue :
[`docs/quickstart.fr.md`](docs/quickstart.fr.md). En bref :

### Prérequis

Linux, git, Python ≥ 3.11 (bibliothèque standard seule), [Herdr App](https://herdr.dev)
(`herdr-app`, `hc`), Claude Code (pilote et exécutants) et Codex CLI (relecteur). Outils
facultatifs (Herdr TUI, `jq`, `inotifywait`) : [`docs/quickstart.fr.md` §1](docs/quickstart.fr.md#1-prérequis).

```bash
git --version && python3 --version && herdr-app --version && hc --version && claude --version && codex --version
```

### Installer

```bash
git clone https://github.com/TiPunchLabs/agent-workflow.git && cd agent-workflow
# écrire projects.local.toml avec des chemins absolus : docs/quickstart.fr.md, section 3
printf 'schema = 1\n' > missions.local.toml
printf 'schema = 1\n' > state/attention.local.toml
bin/aw check                     # doit afficher OK (créer d'abord le missions_dir du projet : §3)
herdr-app/install.sh             # copie layouts/*.json et mods/tp-* dans ~/.config/herdr-app
```

### Démarrer

Dans un terminal de la fenêtre Herdr App, dans le dossier du poste :

```bash
herdr-app do layout.switch --name tipunch-native   # le layout AMW ; repli : tipunch-mission
bin/aw herdr pilot                                 # ce terminal devient le seul pilote
claude --permission-mode acceptEdits --allowedTools "Bash(bin/aw:*)" "Bash(herdr:*)" "Bash(git -C:*)" "Bash(jq:*)"
```

Puis dire « Nouvelle mission sur <projet> : … ». Sans Herdr App (Herdr TUI) :
[`docs/quickstart.fr.md` §5](docs/quickstart.fr.md#5-démarrer-le-pilote).

### Personnaliser le layout

La fenêtre est un seul fichier de layout, `herdr-app/layouts/tipunch-native.json` (blocs, tailles,
couleurs, options), dont les blocs affichent les mods `tp-*` de `herdr-app/mods/`. `install.sh`
copie les deux dans `$HERDR_APP_HOME` (par défaut `~/.config/herdr-app`) ; Herdr App les recharge à
chaud. Du changement le plus léger au plus lourd :

| Niveau | Ce qui change | Comment | Après `install.sh` |
|---|---|---|---|
| 1. Options | Zone Attention (Complète, Compacte, Masquée), Notifications d'attention, Métriques dans l'en-tête, Workers inactifs | Réglages › Look pendant que `tipunch-native` est affiché (palette : « AMW: Layout Settings ») ; aucun fichier à modifier | conservé (`settings.json`) |
| 2. Raccourcis | touches pour replier les colonnes ou pour les entrées AMW de la palette | modifier `<home>/keys.json` à la main : [`herdr-app/README.fr.md`](herdr-app/README.fr.md#replier-les-colonnes-latérales) | conservé : l'installateur n'écrit jamais `keys.json` |
| 3. JSON du layout | structure, tailles, couleurs, onglets de contexte | modifier une copie sous votre propre nom (ci-dessous) | votre copie est conservée ; une modification du `tipunch-native.json` installé est signalée `DIFFERS` par `--check` et remplacée au passage suivant (ancien fichier dans `<home>/backups/`) |
| 4. Mods `tp-*` | ce qu'un panneau montre ou fait | modification du code dans `herdr-app/mods/` et `herdr-app/shared/amw.js`, puis `install.sh` : du développement, pas de la configuration | [Capacités natives utilisées, et extension](herdr-app/README.fr.md#capacités-natives-utilisées-et-extension), [ADR 0016](docs/adr/0016-native-first.fr.md) |

Exemple minimal (niveau 3), un layout à vous sans l'onglet Changes :

```bash
H=${HERDR_APP_HOME:-$HOME/.config/herdr-app}
cp "$H/layouts/tipunch-native.json" "$H/layouts/my-amw.json"   # le nom du fichier est le nom du layout
# dans my-amw.json, supprimer le bloc dont l'"id" est "ctx-changes"
herdr-app do layout.switch --name my-amw
herdr-app status                                               # layout my-amw, errors []
```

La copie garde `"props": {"native": true}` : les mods `tp-*` s'y comportent comme dans
`tipunch-native`. Ses options repartent de leurs valeurs par défaut (elles sont enregistrées par nom
de layout) et une section `"layout:tipunch-native"` de `keys.json` ne s'y applique pas. `install.sh`
ne la met jamais à jour : la recopier après une mise à jour.
À la place de `cp`, `herdr-app do layout.clone '{"name":"tipunch-native","as":"my-amw"}'` fait la
copie avec vos options enregistrées et l'affiche (le nom ne doit pas encore exister).

Ce que ces niveaux permettent d'organiser : zone 02 affichée ou masquée (niveau 1 ; masquée, le
centre d'attention s'ouvre depuis `ATTENTION · N`), workers inactifs listés ou seulement comptés
(niveau 1), métriques de l'en-tête (niveau 1), colonne de gauche (Spaces, 04 — Missions,
01 — Équipe) et de droite (05 — Contexte et ses onglets) repliées par les boutons de la barre du
haut ou les touches du niveau 2, onglets de contexte retirés (niveau 3). `tipunch-mission` montre
la zone 02 et 03 — Validation côte à côte. Réordonner les panneaux ou ajouter une vue relève du
niveau 3 ou 4.

### Vérifier

```bash
bin/aw check                   # OK: … 0 error(s)
herdr-app/install.sh --check   # check: N unchanged, 0 differ or missing
bin/aw herdr status            # dernière ligne : pilot: <terminal>
```

La fenêtre affiche le mot-symbole AMW dans l'en-tête (Papier, selon le
réglage clair/sombre du système ; voir [`herdr-app/README.fr.md`](herdr-app/README.fr.md#apparence--papier-clair-et-papier-sombre)), 04 — MISSIONS et 01 — ÉQUIPE
(« Pilote · 1 ») à gauche, 05 — CONTEXTE à droite. « Pilote · 0 » : lancer `bin/aw herdr pilot`
dans le terminal du pilote. Autres symptômes : [`docs/quickstart.fr.md` §9](docs/quickstart.fr.md#9-dépannage),
[`herdr-app/README.fr.md`](herdr-app/README.fr.md#dépannage).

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
| `state/attention.example.toml` | `state/attention.local.toml` | minutes du propriétaire (historique, facultatif) |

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
  <argv affiché par `bin/aw herdr launch review --role reviewer --mission <id> --dry-run`, après "codex">
herdr pane rename "$HERDR_PANE_ID" "REVUE — Codex"
```

Note Codex : réseau coupé, le sandbox Linux de Codex refuse le socket unix de Herdr
(`Operation not permitted`, observé le 2026-11-14). Un relecteur n'a pas besoin de Herdr ;
seul le pilote pilote Herdr, depuis Claude Code.

L'état survit à un redémarrage : tout est dans `missions.local.toml` et `state/`.

## Notifications (optionnel)

Le pilote reçoit déjà les lignes `REPORT READY` / `REVIEW READY` / `BLOCKED` des agents (voir
Fonctionnement) ; `bin/aw-watch` ajoute une notification bureau à chaque écriture d'artefact.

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
| `bin/review-tools/` | oui | sources des enveloppes pré-autorisées du relecteur Codex (pytest, docker, trash, signal), modèle de ses règles Codex et `install` (copies de confiance dans `~/.local/libexec/agent-workflow/`) |
| `herdr-app/` | oui | layouts Herdr App `tipunch-native` (par défaut) et `tipunch-mission` (repli), mods `tp-*`, `install.sh` |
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
