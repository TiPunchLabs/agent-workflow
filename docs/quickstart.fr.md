# Démarrage rapide

🇬🇧 [English](quickstart.md) | 🇫🇷 **Français**

Du `git clone` à un pilote démarré, un projet enregistré, une première mission et un premier
« Fais-moi le point », sur une seule page. Elle s'adresse à quelqu'un qui utilise déjà un agent
de code. Les commandes shell des sections 1 à 4 et 7 ont été exécutées dans un clone neuf et leurs sorties
sont copiées de ces exécutions ; les commandes qui modifient la fenêtre Herdr App réelle ou
démarrent un agent (sections 4 et 5) le signalent là où elles apparaissent. Les chemins comme
`/home/you/...` désignent vos propres chemins absolus.

## 1. Prérequis

| Outil | Vérification | Sert à |
|---|---|---|
| Linux, git | `git --version` | le poste et vos projets |
| Python ≥ 3.11 (bibliothèque standard uniquement) | `python3 --version` | `bin/aw` |
| [Herdr App](https://herdr.dev) (`herdr-app`, `hc`) | `herdr-app --version && hc --version` | la fenêtre et les terminaux des agents (par défaut) |
| Herdr TUI (`herdr`), optionnel | `herdr --version` | repli si vous n'utilisez pas Herdr App |
| [Claude Code](https://code.claude.com/docs/fr/overview) | `claude --version` | pilote et exécutants |
| [Codex CLI](https://github.com/openai/codex) | `codex --version` | relecteur indépendant |
| `jq` | `jq --version` | commandes Herdr TUI |
| `inotifywait` (paquet `inotify-tools`), optionnel | `command -v inotifywait` | notifications (`bin/aw-watch`) |

Chaque vérification affiche une version (ou un chemin pour `inotifywait`). Versions vérifiées
pour ce guide : Herdr App 0.1.20, hc 0.1.23, Herdr 0.9.5, Claude Code 2.1.337, Codex CLI 0.172.0.

## 2. Cloner

```bash
git clone https://github.com/TiPunchLabs/agent-workflow.git && cd agent-workflow
```

La suite de cette page s'exécute depuis ce dossier : le dossier du poste.

## 3. Registres : enregistrer le poste et un premier projet

Les registres sont des fichiers TOML locaux à la machine, ignorés par git. `bin/aw` ne développe
ni `~` ni les variables d'environnement : écrivez des chemins absolus. Le schéma complet, commenté,
est dans [`../projects.example.toml`](../projects.example.toml) et
[`../missions.example.toml`](../missions.example.toml).

Créez `projects.local.toml` avec votre éditeur. Un fichier minimal valide, pour un poste cloné
dans `/home/you/agent-workflow` et un projet dans `/home/you/code/my-app` :

```toml
schema = 1

[pilot]
folder = "/home/you/agent-workflow"
agent_name = "pilotage"
kind = "claude"
start_args = ["--permission-mode", "acceptEdits", "--allowedTools", "Bash(bin/aw:*)", "Bash(herdr:*)", "Bash(git -C:*)", "Bash(jq:*)"]
label = "PILOTAGE — Claude"
correction_cycles_default = 2

[reviewer]
label = "REVUE — Codex"
agent_name = "review"
kind = "codex"
cwd = "/home/you/agent-workflow"
start_args = ["-C", "/home/you/agent-workflow", "-c", "check_for_update_on_startup=false"]

[[projects]]
id = "my-app"
path = "/home/you/code/my-app"
missions_dir = "docs/missions"
family = "application"               # website | application | video | course
default_branch = "main"
artifact_convention = "laptop-bootstrap-v1"
max_reviews = 3
executor_default = "claude"
reviewer_default = "codex"
executor_args = ["--permission-mode", "acceptEdits"]
```

Les champs Herdr TUI du modèle (`herdr_workspace`, `pane`, `[projects.herdr]`) ne sont pas
nécessaires avec Herdr App ; `bin/aw check` ne les exige pas.

Partez ensuite de registres de missions et d'attention vides, créez le dossier de missions du
projet, et validez :

```bash
printf 'schema = 1\n' > missions.local.toml
printf 'schema = 1\n' > state/attention.local.toml
mkdir -p /home/you/code/my-app/docs/missions
bin/aw check
```

Sortie attendue (la seconde ligne seulement quand les données des panneaux ont changé) :

```text
OK: 1 project(s), 0 mission(s), 0 error(s), 0 warning(s)
PUBLISHED /home/you/agent-workflow/.amw-herdr.json
```

Vous pouvez aussi enregistrer le projet plus tard en le demandant au pilote ; il modifie
`projects.local.toml` et lance lui-même `bin/aw check`.

## 4. Installer le layout Herdr App

```bash
herdr-app/install.sh
```

```text
installed into /home/you/.config/herdr-app: 57 added, 0 updated, 0 unchanged; backup: none
show it: herdr-app do layout.switch --name tipunch-native   (previous layout: --name tipunch-mission)
```

Une seconde exécution affiche `0 added, 0 updated, 57 unchanged`. `herdr-app/install.sh --check`
ne fait que signaler les écarts. Définissez `HERDR_APP_HOME` pour installer ailleurs que dans
`~/.config/herdr-app`. Passez ensuite votre fenêtre sur le layout :

```bash
herdr-app do layout.switch --name tipunch-native     # repli : --name tipunch-mission
```

Cette commande modifie la fenêtre Herdr App ouverte (elle n'a pas été exécutée pendant le test
de ce guide). Détails : [`../herdr-app/README.fr.md`](../herdr-app/README.fr.md).

## 5. Démarrer le pilote

**Herdr App (par défaut).** Ouvrez un terminal dans la fenêtre, placez-vous (`cd`) dans le
dossier du poste, enregistrez ce terminal comme unique pilote, puis démarrez-y Claude Code avec
les `[pilot].start_args` :

```bash
cd /home/you/agent-workflow
bin/aw herdr pilot
claude --permission-mode acceptEdits --allowedTools "Bash(bin/aw:*)" "Bash(herdr:*)" "Bash(git -C:*)" "Bash(jq:*)"
```

`bin/aw herdr pilot` étiquette le terminal (`amw.role=pilot`), renomme son onglet « Poste de
pilotage » et se termine par `PILOT <terminal>`. Lancez-le depuis un terminal de la fenêtre
Herdr App : ailleurs, il s'arrête sur
`FAIL no terminal given and HC_TERMINAL_ID is unset (not inside Herdr App?)`. Vérifiez avec
`bin/aw herdr status` (dernière ligne `pilot: <terminal>`). Tant qu'aucun pilote n'est
enregistré, le panneau 01 — ÉQUIPE affiche « Pilote · 0 ». Ces commandes agissent sur la fenêtre
réelle et n'ont pas été exécutées pendant le test de ce guide ; leur comportement est documenté
dans [`../CLAUDE.fr.md`](../CLAUDE.fr.md) §4c.

**Herdr TUI (repli).** Lancez `herdr`, ouvrez un pane shell dans le dossier du poste, puis :

```bash
herdr agent start pilotage --kind claude --pane "$HERDR_PANE_ID" -- \
  --permission-mode acceptEdits --allowedTools "Bash(bin/aw:*)" "Bash(herdr:*)" "Bash(git -C:*)" "Bash(jq:*)"
herdr pane rename "$HERDR_PANE_ID" "PILOTAGE — Claude"
```

Le pilote lit [`../CLAUDE.md`](../CLAUDE.md) au démarrage. Il vous parle en français (réglé dans
`CLAUDE.md`) ; ses artefacts sont en anglais.

## 6. Votre première mission

Dans le pilote, dites ce que vous voulez, en quelques mots :

> « Nouvelle mission sur my-app : ajouter un endpoint /health qui renvoie la version »

Le pilote ouvre une session ordinaire et se retire quand vous voulez travailler vous-même avec le
modèle (« ouvre-moi une session sur my-app pour explorer… »). Ici, vous demandez un résultat : il
mène donc une mission, aussi épaisse que le besoin. La plus petite laisse un `mission.md` de quelques
lignes et une entrée de registre, emploie un sous-agent natif ou un exécutant, et finit par une
réponse courte. Pour une mission complète, il :

1. lit le projet et écrit `mission.md` dans
   `/home/you/code/my-app/docs/missions/<AAAA-MM-JJ>-<slug>/` (objectif, critères d'acceptation
   avec leur vérification, hypothèses, limites, plafond de revues) ;
2. enregistre la mission dans `missions.local.toml` et lance `bin/aw check` ;
3. démarre un exécutant (une session Claude Code distincte dans le dossier du projet) qui livre
   `report.md`, puis, quand le risque l'exige, un relecteur Codex qui écrit
   `reviews/review-N.md` ;
4. fait suivre corrections et nouvelles revues jusqu'à ce que les critères tiennent ou que le
   plafond de revues soit atteint.

Votre mandat peut couvrir plusieurs actions (« … jusqu'à la pull request ») : il ne redemande pas
ce que vous avez nommé. Il revient pour les décisions réservées : un changement significatif de
périmètre, une opération irréversible, la production, un cycle de revue au-delà du plafond, tout
ce que vous n'avez pas nommé, ou un blocage qu'il ne peut lever (par exemple un dialogue de
permission ou de confiance d'un agent : il n'y répond jamais lui-même). Chaque demande arrive avec
une recommandation, une alternative et les conséquences.
Cycle de vie complet : [`../CLAUDE.fr.md`](../CLAUDE.fr.md) §2–§3.

## 7. « Fais-moi le point »

Dites « Fais-moi le point » au pilote à tout moment. C'est en lecture seule : vous obtenez les
décisions qui vous attendent (un court bloc chacune), puis une ligne par mission active avec son
dernier état vérifiable et sa prochaine action. « Reprends la mission <id> » enchaîne les étapes
déjà autorisées et s'arrête à votre prochaine décision.

Le pilote construit le point à partir de `bin/aw point`, que vous pouvez lancer vous-même. Avec
une mission en cadrage et une décision ouverte, il affiche :

```text
# Point — 2026-11-28T19:47-04:00

## Decisions for the owner (1)
- [my-app/2026-11-28-health-endpoint] D1: Expose the version string publicly on /health?
    recommendation: Yes, it is already in the public changelog.
    alternative: Return only {status: ok}.

## Active missions (1)
- my-app/2026-11-28-health-endpoint [framing] owner=pilot version=- reviews=0/3
    next: Owner: confirm the acceptance criteria in mission.md.
    NEW mission.md (mission, final, verdict=-, 2026-11-28T19:47-04:00)

## Closed missions: 0 (no new artifact)
```

## 8. Où tout atterrit

| Quoi | Où |
|---|---|
| `mission.md`, `report.md`, `reviews/review-N.md`, `AUDIT.md` | le projet : `<path>/<missions_dir>/<AAAA-MM-JJ>-<slug>/` |
| projets, pilote, relecteur | `projects.local.toml` (dossier du poste) |
| missions, étapes, critères, décisions, état de reprise | `missions.local.toml` |
| artefacts traités, tentatives de revue | `state/*.local.toml` (ajout seul) |
| données des panneaux Herdr App | `.amw-herdr.json`, généré par `bin/aw`, jamais édité |

Rien n'est perdu quand un agent ou la fenêtre redémarre : la session suivante reprend à partir
de ces fichiers.

## 9. Dépannage

| Vous voyez | Cause | Correction |
|---|---|---|
| `FAIL pilot.folder missing or not a directory` et `path not a directory: /path/to/example-app` | `projects.example.toml` copié sans être modifié | écrire des chemins absolus (section 3) |
| `FAIL mission example-app/2026-01-01-example-mission: dir not found …` | `missions.example.toml` copié tel quel : sa mission d'exemple pointe vers un projet inexistant | `printf 'schema = 1\n' > missions.local.toml` |
| `FAIL project my-app: missions_dir not found: /home/you/code/my-app/docs/missions` | le projet n'a pas encore de dossier de missions | le créer avec `mkdir -p`, puis `bin/aw check` |
| `FAIL toml: Expected ']' at the end of a table declaration (at line 2, column 7)` | erreur de syntaxe TOML | corriger la ligne indiquée dans le message |
| `FAIL mission <id>: unknown project <x>` | le `project` d'une mission ne correspond à aucun `[[projects]].id` | aligner les identifiants |
| `herdr-app not found in PATH` (de `herdr-app/install.sh`) | Herdr App absent ou hors du `PATH` | installer Herdr App, vérifier `herdr-app --version` |
| `FAIL no terminal given and HC_TERMINAL_ID is unset (not inside Herdr App?)` | `bin/aw herdr pilot` lancé hors d'un terminal Herdr App | le lancer dans un terminal de la fenêtre |
| « Pilote · 0 » dans la fenêtre | aucun terminal enregistré comme pilote, ou plusieurs | `bin/aw herdr status`, puis `bin/aw herdr pilot` dans le terminal du pilote |

Autres symptômes de la fenêtre : [`../herdr-app/README.fr.md`](../herdr-app/README.fr.md#dépannage).

## 10. Pour aller plus loin

- Usage quotidien, redémarrages, notifications et vérifications : [`../README.fr.md`](../README.fr.md).
- Règles du pilote (cycle de vie, passages de relais, décisions réservées, libellés) : [`../CLAUDE.fr.md`](../CLAUDE.fr.md).
- Règles du relecteur et format de revue : [`../AGENTS.fr.md`](../AGENTS.fr.md).
- Composants et emplacement de chaque état : [`architecture.fr.md`](architecture.fr.md).
- Tests, lint et pre-commit : [`development.fr.md`](development.fr.md).
