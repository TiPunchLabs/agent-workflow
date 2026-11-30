# Layout TiPunch Mission pour Herdr App

🇬🇧 [English](README.md) | 🇫🇷 **Français**

La fenêtre Herdr App de l'Agent Mission Workflow : qui pilote, quels exécutants et relecteurs
travaillent sur quelle mission, ce qui attend le propriétaire sur toutes les missions actives, les critères d'acceptation et leurs
preuves, et le journal de mission. Tout vient des registres du workflow : les labels des
terminaux herdr-core écrits par `bin/aw herdr …` et `.amw-herdr.json` généré par `bin/aw`.

```
┌ TiPunch Labs / Herdr ───────────────────────────────────────────────────────────┐
│ Spaces       │ 02 — ATTENTION  n en attente · p projets   │ 03 — VALIDATION     │
│ 01 — ÉQUIPE  │ Décision  projet · mission · question      │ ✓ / ○ / × critères  │
│ Pilote · 1   │ … une ligne par élément, défile (200 px)   │ preuves             │
│ Workers · n  ├────────────────────────────────────────────┤ journal (AUDIT.md,  │
│ Revue · n    │ onglets + terminal actif (JetBrains Mono 14)│ 60 dernières lignes)│
│ À affecter   │                                            │                     │
└──────────────┴────────────────────────────────────────────┴─────────────────────┘
```

## Contenu

| Chemin | Rôle |
|---|---|
| `layouts/tipunch-mission.json` | le layout (couleurs, interface Space Grotesk, terminaux JetBrains Mono 14) |
| `mods/tp-brand` | barre du haut : logo, Space Grotesk (OFL), boutons pour replier les colonnes de gauche et de droite (icônes Lucide, ISC) |
| `mods/tp-team` | 01 — Équipe : agents groupés par `amw.role` ; un clic sur une carte affiche son terminal |
| `mods/tp-decision` | 02 — Attention : tout ce qui attend le propriétaire, toutes missions actives (mission suivie d'abord) ; un clic sur une ligne ouvre le pilote ou l'agent bloqué |
| `mods/tp-evidence` | 03 — Validation : critères de toutes les missions actives, ou critères et journal de la mission suivie |
| `shared/amw.js` | liaison des rôles et lecture des données, copié dans chaque mod par l'installeur |
| `install.sh` | installeur idempotent |

## Installer ou mettre à jour

```bash
herdr-app/install.sh            # checks every mod, then copies what changed
herdr-app/install.sh --check    # drift report only; exit 1 if the installed copy differs
herdr-app do layout.switch --name tipunch-mission
```

- Cible : `$HERDR_APP_HOME`, sinon `~/.config/herdr-app`.
- Chaque mod passe `herdr-app check` avant toute copie ; un échec n'installe rien.
- Les fichiers différents sont sauvegardés dans `<home>/backups/tipunch-<heure>/` avant
  remplacement ; rien n'est jamais supprimé. Un second passage affiche `0 added, 0 updated`.
- L'application recharge les mods à chaud ; aucun redémarrage n'est nécessaire.

## Replier les colonnes latérales

Deux boutons de la barre du haut masquent ou affichent une colonne : celui de gauche (tout à
gauche) la colonne `sidebar` (Spaces + 01 — Équipe), celui de droite (tout à droite) la colonne
`validation` (03 — Validation). Ils restent visibles quand une colonne est masquée : une colonne
repliée se rouvre toujours à la souris. L'icône est vert citron quand sa colonne est affichée,
grise quand elle est repliée ; l'infobulle et le libellé pour lecteur d'écran disent « Replier »
ou « Déplier » avec le raccourci. L'état est lu dans la disposition vivante : il est juste aussi
après un basculement au clavier.

`install.sh` n'installe pas les raccourcis (modifier `keys.json` fait de tout le fichier celui de
la personne, et l'installeur n'y fusionne jamais rien). Les ajouter à la main dans la section
`global` de `<home>/keys.json` :

```json
"ctrl-shift-a": "layout.toggle:sidebar",
"ctrl-shift-d": "layout.toggle:validation"
```

Le raccourci par défaut de Herdr `ctrl-shift-b` bascule aussi `sidebar`.

## Branchement (fait par le pilote)

```bash
bin/aw herdr pilot                 # in the pilot's own terminal ($HC_TERMINAL_ID)
bin/aw herdr focus <mission id>    # what the panels show; --none for the empty state
bin/aw herdr launch exec-foo --role worker --mission <id> --subject "two words"
bin/aw herdr status
bin/aw herdr say "text" [--mission <id>]   # message to the owner; --clear when handled
```

Labels : `amw.role` (`pilot` | `worker` | `reviewer`), `amw.name`, `amw.mission`, et sur le
pilote `amw.root` (le dossier qui contient `.amw-herdr.json`). Règles complètes : `CLAUDE.fr.md` §4c.

## Ce que montre la zone Attention

Une ligne par élément : la mission suivie d'abord, puis les éléments sans mission, puis les
autres missions ; les textes longs passent à la ligne, rien n'est écarté, le bloc défile. Ce qui
compte est décidé à deux endroits seulement : les éléments publiés par `bin/aw`
`attention_items()` (`attention` dans `.amw-herdr.json`), les états vivants des agents par
`liveWaiting()` dans `shared/amw.js` (ils changent entre deux publications) :

| Libellé | Source |
|---|---|
| Décision | `[[missions.decisions]]` ouvertes |
| Mission bloquée | mission `status = "blocked"` |
| Décision attendue | `status = "awaiting_decision"` sans décision ouverte enregistrée |
| À toi | `owner_current = "owner"` sans décision ouverte enregistrée |
| Message du pilote | `bin/aw herdr say` (les 5 derniers, avec l'heure ; `state/messages.local.json`, ignoré par git) |
| Dialogue bloqué | agent vivant à l'état `blocked` (dialogue de confiance, de permission) : `liveWaiting()` ; les autres états n'attendent rien |

Une lecture sans réponse au bout de 10 s ne fige plus un panneau : il affiche « Lecture sans
réponse … » et réessaie une fois (le pont ne sait pas annuler une lecture : au plus deux lectures
en vol). Un `.amw-herdr.json` écrit avant la liste d'attention affiche « Données à republier :
bin/aw herdr publish ».

## Ce que montre la colonne Validation

Deux vues, choisies par les boutons sous le titre (le choix est mémorisé sur cette machine) :

- « Toutes les missions » (par défaut) : une ligne de synthèse (« 34 critères · 21 OK · 12 à
  faire · 1 en échec · 3 missions sans critères »), puis un bloc par mission publiée : projet ·
  titre, une barre de progression avec « 3/5 OK », puis ses critères (✓ validé, ○ à faire,
  × en échec). La mission suivie vient d'abord, puis les autres par projet, les missions
  `on_hold` en dernier et atténuées. Une mission sans critères tient sur une ligne atténuée
  « aucun critère publié » et compte dans la synthèse. Le filtre « À faire » (par défaut) ne
  montre que les critères à faire ou en échec ; « Tout » les montre tous.
- « Mission suivie » : les critères avec leurs preuves et le journal de la mission suivie.

Le comptage, l'ordre et le filtre sont décidés à un seul endroit, `criteriaOverview()` dans
`shared/amw.js` (tests dans `tests/amw.test.mjs`). Les mêmes bascules existent en commandes de
mod pour `keys.json` : `tp-evidence.view` et `tp-evidence.filter`.

## Ce que les panneaux ne font pas

- Ils ne déduisent jamais un rôle d'un nom de modèle, d'un nombre d'agents, d'un nom d'onglet
  ou du dossier de l'espace. Sans label → « À affecter ». Aucun pilote vivant, ou plusieurs →
  « Pilote · 0 » et une consigne de reprise.
- Ils ne renomment aucun onglet et n'écrivent aucun fichier. `bin/aw herdr pilot` nomme
  l'onglet du pilote une fois.
- Ils n'affichent jamais le titre du terminal (Claude Code le tire de sa conversation).

## Dépannage

| Symptôme | Vérifier | Corriger |
|---|---|---|
| « Pilote · 0 » | `bin/aw herdr status` | dans le terminal du pilote : `bin/aw herdr pilot` |
| « Aucune mission suivie » | `hc get <pilote> --json` → `amw.mission` | `bin/aw herdr focus <id>` |
| « Mission suivie … absente » | mission en `status = "done"` ou non publiée | `bin/aw herdr publish` |
| Aucun critère | `[[missions.criteria]]` absent | les ajouter, puis `bin/aw check` |
| Erreur dans un panneau | `herdr-app status` → `errors` | `herdr-app/install.sh --check`, puis réinstaller |
