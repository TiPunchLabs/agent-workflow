# Layouts TiPunch pour Herdr App

🇬🇧 [English](README.md) | 🇫🇷 **Français**

La fenêtre Herdr App de l'Agent Mission Workflow : qui pilote, quels exécutants et relecteurs
travaillent sur quelle mission, ce qui attend le propriétaire sur toutes les missions actives, et les critères d'acceptation
de toutes les missions actives. Tout vient des registres du workflow : les labels des
terminaux herdr-core écrits par `bin/aw herdr …` et `.amw-herdr.json` généré par `bin/aw`.

Layout par défaut depuis le 2026-12-04 : `tipunch-native`. `tipunch-mission` (schéma plus bas)
reste installé comme repli.

```
┌ AMW │ pilote t2 · espace  ATTENTION · N  n ouvertes · n bloquée · workers · n terminées ┐
│ Spaces          │ onglets + terminal actif (JetBrains Mono 14)      │ 05 — CONTEXTE  mission choisie  │
│ 04 — MISSIONS   │                                                   │ dossier Files/Changes · ← pilote│
│ projet          │                                                   ├─────────────────────────────────┤
│  mission ● N    │                                                   │ Validation │ Files │ Changes │  │
│ 01 — ÉQUIPE     │                                                   │ Report                          │
│ Pilote · 1      │                                                   │ 03 — VALIDATION / onglet        │
│ Workers · n     │                                                   │                                 │
└─────────────────┴───────────────────────────────────────────────────┴─────────────────────────────────┘
  À la demande : centre d'attention (clic sur ATTENTION · N ou un toast), statistiques (clic sur
  un compteur), entrées « AMW: … » de la palette (Ctrl+Maj+P, taper « amw »). Zone 02 masquée par défaut.
```

`tipunch-mission` (repli) :

```
┌ AMW │ ──────────────────────────────────────────────────────────────────────────┐
│ Spaces       │ 02 — ATTENTION  n en attente · p projets   │ 03 — VALIDATION     │
│ 01 — ÉQUIPE  │ Décision  projet · mission · question      │ n critères · n OK   │
│ Pilote · 1   │ … une ligne par élément, défile (200 px)   │ À faire / Tout      │
│ Workers · n  ├────────────────────────────────────────────┤ un bloc / mission   │
│ Revue · n    │ onglets + terminal actif (JetBrains Mono 14)│ ✓ / ○ / × critères  │
│ À affecter   │                                            │                     │
└──────────────┴────────────────────────────────────────────┴─────────────────────┘
```

## Contenu

| Chemin | Rôle |
|---|---|
| `layouts/tipunch-mission.json` | le layout précédent, gardé comme repli (thèmes Papier, interface Space Grotesk, terminaux JetBrains Mono 14) |
| `themes/` | `papier-light`, `papier-dark` (l'aspect AMW) et `tipunch-ink` (l'aspect historique) ; voir « Apparence » |
| `mods/tp-brand` | barre du haut et entrées AMW de la palette (S4, un seul écouteur) : identité tirée de `brand.js` (mot-symbole AMW et Pli dans `logo/` ; l'ancien logo TiPunch Labs pour `tipunch-ink`), polices Papier et Space Grotesk (OFL) dans `fonts/`, boutons pour replier les colonnes de gauche et de droite (icônes Lucide, ISC) |
| `mods/tp-team` | 01 — Équipe : agents groupés par `amw.role` ; un clic sur une carte affiche son terminal ; un clic sur le titre la replie |
| `mods/tp-decision` | 02 — Attention : tout ce qui attend le propriétaire, toutes missions actives (mission suivie d'abord) ; un clic sur une ligne ouvre le pilote ou l'agent bloqué |
| `mods/tp-evidence` | 03 — Validation : critères de toutes les missions actives (mission suivie d'abord) |
| `layouts/tipunch-native.json` | le layout par défaut (S2–S4) : compteurs dans l'en-tête, liste des missions, colonne de contexte à onglets ; voir « Le layout natif » |
| `mods/tp-missions` | 04 — Missions (tipunch-native) : missions ouvertes par projet ; un clic sélectionne la mission que montrent les panneaux ; un clic sur le titre la replie |
| `mods/tp-context` | 05 — Contexte (tipunch-native) : mission sélectionnée, dossier montré par Files/Changes, ligne d'écart et « Voir l'exécuteur » ; un clic sur le titre la replie |
| `mods/tp-tabs` | bande d'onglets de la pile de contexte (Validation, Files, Changes, Report) |
| `mods/tp-attention` | centre d'attention (S3) : dialogue ouvert depuis le compteur de l'en-tête ou un toast ; tout ce qui attend, par projet et mission, détail de décision, navigation ; n'enregistre rien ; « Détacher ↗ » l'ouvre dans sa propre fenêtre du système (lecture seule, « Rattacher » la ramène) |
| `mods/tp-stats` | Statistiques (S4) : dialogue ouvert depuis la palette ou les compteurs de l'en-tête ; affiche le bloc `stats` publié, en lecture seule ; « Détacher ↗ » l'ouvre dans sa propre fenêtre du système |
| `mods/tp-report` | onglet Report (tipunch-native) : `report.md`, revues et `mission.md` de la mission, Markdown en lecture seule |
| `shared/amw.js` | liaison des rôles et lecture des données, copié dans chaque mod par l'installeur |
| `detached/` | layouts et `tp-quiet` (toasts muets) des fenêtres détachées : des `herdr-app` séparés aux dossiers `<home>-amw-attention` et `<home>-amw-stats`, préparés par `install.sh` |
| `install.sh` | installeur idempotent |

## Installer ou mettre à jour

```bash
herdr-app/install.sh            # checks every mod, then copies what changed
herdr-app/install.sh --check    # drift report only; exit 1 if the installed copy differs
herdr-app do layout.switch --name tipunch-native    # ou tipunch-mission (layout précédent)
```

- Cible : `$HERDR_APP_HOME`, sinon `~/.config/herdr-app`.
- Chaque mod passe `herdr-app check` avant toute copie ; un échec n'installe rien.
- Les fichiers différents sont sauvegardés dans `<home>/backups/tipunch-<heure>/` avant
  remplacement ; rien n'est jamais supprimé. Un second passage affiche `0 added, 0 updated`.
- L'application recharge les mods à chaud ; aucun redémarrage n'est nécessaire.

## Apparence : Papier clair et Papier sombre

Les deux layouts portent l'identité AMW (Pli + MW, « Agent Mission Workflow », mention
« by TiPunch Labs » : PD-17) dans deux thèmes, `papier-light` et `papier-dark` (`themes/`, installés par `install.sh`). L'aspect
historique reste disponible avec le thème `tipunch-ink`, identique au pixel près à la version
précédente.

- **Par défaut.** Chaque layout nomme la paire `{light: papier-light, dark: papier-dark}`. Sans
  `appearance` dans `<home>/settings.json`, la fenêtre suit le réglage clair/sombre du système ;
  si le système ne dit rien, le sombre par défaut de Herdr s'applique (Papier sombre). Une
  configuration existante avec `"appearance": "dark"` affiche Papier sombre après installation.
  L'installeur n'écrit ni `settings.json` ni aucun choix mémorisé.
- **Passer en clair / sombre.** Réglages → apparence, ou `appearance` dans `settings.json`
  (`"light"`, `"dark"`, ou absent pour suivre le système). La fenêtre suit tout de suite, sans
  redémarrage.
- **Aspect historique.** En apparence sombre, sur chaque layout AMW utilisé (le choix est
  mémorisé par layout) : `herdr-app do app.theme --name tipunch-ink`, ou choisir « tipunch-ink »
  dans le sélecteur de thème. Un choix ne règle que la moitié qui correspond à la luminosité du
  thème : en apparence claire, il apparaît une fois passé en sombre. Retour à Papier : choisir
  `papier-dark` de la même façon.
- **Persistance.** Les choix sont dans `<home>/layouts/.state/<layout>.json` (`theme`) et
  survivent à un redémarrage. Aucune commande ne les efface (`layout.reset` refuse ces layouts) :
  on revient en choisissant de nouveau. Herdr oublie les choix mémorisés quand un fichier de
  layout change : après une mise à jour qui modifie `layouts/*.json`, choisir de nouveau
  `tipunch-ink` si on l'utilise.
- **Fenêtres détachées** (« Détacher ↗ ») : avant d'en démarrer une, le lanceur copie dans le
  home détaché l'`appearance` de la fenêtre principale et le choix de thème de son layout AMW
  (`LOOK_SYNC`, voir « Ce que les panneaux ne font pas »). La copie n'a lieu qu'à chaque
  « Détacher » : une fenêtre détachée déjà ouverte garde son aspect jusqu'au prochain
  « Détacher » (une fenêtre ouverte suit alors tout de suite l'apparence copiée ; un choix de
  thème s'applique à son prochain démarrage). Sans `appearance` nulle part, les deux fenêtres
  suivent le réglage du système en direct.
  Leurs données suivent la fenêtre principale : toutes les 3 s, elles lisent (sans jamais y écrire)
  dans le home principal `view.json`, pour l'espace affiché, et `shared.json`, pour l'élément ouvert
  au moment de « Détacher » (`amw.detached.pick`) ; la lecture s'arrête quand la fenêtre est cachée.
  Si cet espace n'a ni pilote ni données publiées dans son dossier, elles prennent le seul espace
  qui a un pilote actif, sinon le seul qui a un pilote arrêté.
- **Retour arrière.** Aspect seul : choisir `tipunch-ink` comme ci-dessus. Changement entier :
  `git checkout baa9614 -- herdr-app && herdr-app/install.sh` (la base d'avant Papier). Les
  layouts restaurés renomment `ink` et l'emportent sur les choix mémorisés ; les fichiers
  `themes/*.json` restants ne servent plus et sont sans effet. Revenir ensuite à Papier, c'est
  réinstaller cette version ; comme pour tout changement de layout, les choix mémorisés sont
  oubliés et la paire par défaut s'applique.
- **Polices.** Anton (titres), Barlow Condensed (intertitres, libellés), Barlow Semi Condensed
  (texte), embarquées avec leurs licences OFL dans `mods/tp-brand/fonts/` et copiées dans chaque
  home détaché ; JetBrains Mono est livrée avec Herdr. Aucun accès réseau au démarrage.
- **Écarts acceptés par rapport à la charte** (décisions du pilote) : la barre d'onglets
  livrée `tabs` garde le style d'onglet actif de Herdr, un onglet en relief plutôt qu'un aplat
  bleu (PD-8) ; les mods propres à Herdr gardent la police d'interface du layout, Space Grotesk,
  et la barre du haut reste à 42 px avec le mot-symbole compact (PD-10) ; les titres des
  panneaux AMW sont en 22/26 px au lieu de 28/34, parce que le bloc fixe 05 — Contexte et la
  zone 02 en mode compact doivent garder leur contenu (PD-16).
- **Clavier.** Sous Papier, chaque contrôle AMW déclare un anneau de focus de 2 px, mais AMW
  n'ajoute encore aucun arrêt de tabulation : l'accès clavier aux panneaux est une suite à
  donner (PD-14). Les raccourcis des colonnes ci-dessous ne changent pas.
- **Logo seul.** La barre du haut Papier montre le mot-symbole AMW seul (mission
  2026-12-19-amw-topbar-name) : le nom développé et la mention ne sont pas dessinés. Les deux
  vivent dans le nom accessible et l'infobulle du mot-symbole, « AMW — Agent Mission Workflow, by
  TiPunch Labs » (`accessible` de `brand.js`). `tipunch-ink` ne change pas.
- **Fenêtres étroites.** La barre du haut Papier se compacte selon la largeur : d'abord les
  marges (sous 920 px), puis des libellés de compteurs courts (sous 880 px) ; le texte de session
  se tronque avec « … » et les compteurs sont coupés en dernier. Le contrôle d'attention et les deux boutons de colonne restent toujours
  dans la fenêtre. Aucune option mémorisée n'est masquée.

## Le layout natif (tipunch-native)

`tipunch-native` est le layout par défaut (construit en S2–S4 d'AMW Native Herdr Evolution, en
service depuis le 2026-12-04) ; `tipunch-mission` reste à côté comme repli.
Les mods `tp-*` sont partagés : tout ce qui est nouveau ne s'active qu'avec `"props": {"native": true}`,
que seul `tipunch-native.json` pose ; `tipunch-mission` garde son apparence et son comportement, à
deux exceptions près : les deux layouts ne redessinent que si `.amw-herdr.json` a vraiment changé
(Rafraîchissement), et une mission suivie parmi les 10 dernières closes s'affiche dans la zone 02
comme « Mission suivie : … · done » au lieu de « … absente … (close ou non publiée) » (table `closed`).

```
┌ ◧ AMW │ pilote t2 · espace  ATTENTION · n  n ouvertes · n bloquée · w/n workers actifs · n terminées ◨ ┐
│ Spaces        │ 02 — ATTENTION (masquée par défaut)     │ 05 — CONTEXTE mission · ligne dossier  │
│ 04 — MISSIONS │ onglets + terminal du pilote            │ Validation | Files | Changes | Report  │
│ 01 — ÉQUIPE   │                                         │ (files / changes natifs, bare)         │
└───────────────┴─────────────────────────────────────────┴────────────────────────────────────────┘
```

- **Sélection.** Un clic sur une mission dans 04 — Missions enregistre `amw.selected` par le
  `setShared` de Herdr (état d'interface, conservé au redémarrage). Les panneaux la montrent tant
  que l'`amw.mission` du pilote ne change pas ; après `bin/aw herdr focus <autre>`, ils suivent
  de nouveau le pilote. « ← pilote » (titre de 04 — Missions) l'efface. Sélectionner n'écrit
  jamais de label, de fichier ni le registre.
- **Sections repliables.** Un clic sur le titre de 04 — Missions ou de 01 — Équipe (chevron ▾/▸)
  la replie sur cette seule ligne, avec un résumé court : missions ouvertes et missions qui
  attendent le propriétaire (« 4 · 3 en attente »), ou agents, ceux qui attendent une réponse et
  ceux hors ligne (« 3 · 1 en attente · 2 hors ligne »). Le résumé est tronqué dans une colonne
  étroite ; son infobulle le donne en entier. La hauteur libérée va à l'autre section ; les deux
  repliées, le bas de la colonne reste vide. Les sections se replient indépendamment, dans les
  deux layouts, et l'état est un état d'interface (`amw.collapsed` par `setShared`, conservé au
  redémarrage). Les tailles le suivent par le `layout.resize` de Herdr : faire glisser le
  séparateur entre les deux sections est annulé au clic ou au redémarrage suivant.
  05 — Contexte (tipunch-native, colonne de droite) se replie de la même façon. Sa ligne de titre
  (« projet · statut · suivie/sélection ») reste visible et sert de résumé, et les onglets
  Validation / Files / Changes / Report en dessous prennent la hauteur libérée. Dépliée, elle
  garde ses 146 px.
- **Files et Changes sont les panneaux de Herdr.** Ils montrent le dossier du terminal qui a le
  focus, pas la mission sélectionnée. 05 — Contexte nomme toujours ce dossier et le compare au
  worktree de la mission ou au chemin du projet (`missions[].worktree`, `projects[].path` dans `.amw-herdr.json`) : en cas d'écart il le dit et propose « Voir
  l'exécuteur », qui donne le focus au worker de la mission pour que Files/Changes suivent son
  worktree. Le panneau Changes a une zone de commit (`git add -A` + `git commit`) : un clic là
  commite dans le dépôt affiché.
- **Compteurs de l'en-tête** : `.amw-herdr.json` (`missions`, `counts.done`) et agents vivants ;
  un champ absent s'affiche « — », jamais 0. Le compteur d'attention est la liste du centre d'attention (et de 02 — Attention si affichée).
- **Onglet Report** : lit `report.md`, `review-N.md`, `review-N-claude.md` et `mission.md` dans le
  dossier de mission (`missions[].dir`) ; un lien vers l'un d'eux l'ouvre dans l'onglet, les autres liens ne s'ouvrent pas.
  Une mission close reste lisible tant qu'elle fait partie des 10 dernières closes (`closed[].dir`,
  la plus récente d'abord selon la date qui ouvre son texte `closed`, sinon le dernier `opened_at`
  de ses décisions, sinon la date de son id) : la mission suivie par le pilote ou la dernière
  sélection continue d'afficher son rapport, en lecture seule. 04 — Missions, les compteurs, la
  liste d'attention et la vue Validation ne listent que les missions ouvertes.
- **Rafraîchissement.** Toutes les 3 s tant que la fenêtre est visible, chaque panneau relit
  `.amw-herdr.json` et ne redessine que si son texte a changé ; l'onglet Report relit ses fichiers
  de la même façon tant qu'il est affiché. Pas de surveillance de dossier : un `watchFolder` en
  attente était signalé comme tâche bloquée à chaque rechargement, changement de layout et
  fermeture, et restait muet après `install.sh` dans le bac à sable. Chaque panneau libère ses
  minuteurs quand il se ferme ou est rechargé.
- **Options** (Réglages › Look, quand tipunch-native est affiché) : « Zone Attention » masquée
  (défaut depuis S3 : zone 02 retirée, le centre d'attention ouvert depuis « ATTENTION · N » la
  remplace et le terminal du pilote récupère sa hauteur) ou complète (la zone suit son contenu, du seul résumé quand rien n'attend jusqu'à ta hauteur
  enregistrée, et « +N en dessous ↓ » signale les lignes hors champ) ou
  compacte (96 px) ;
  « Notifications d'attention » (actives par défaut) ; « Métriques dans l'en-tête » ; « Workers
  inactifs » (désactivé : workers et relecteurs inactifs, terminés ou hors ligne comptés mais non
  listés). Le panneau règle lui-même ces hauteurs ; une hauteur tirée à la main en « Complète » devient la
  hauteur complète.
- **Revenir ou retirer.** `herdr-app do layout.switch --name tipunch-mission` revient tout de
  suite au layout précédent. Pour défaire le code : `git revert` des commits S2, puis
  `herdr-app/install.sh` (l'installeur ne supprime rien : `tipunch-native.json` et les nouveaux
  dossiers de mods restent inutilisés jusqu'à suppression à la main). Pour retirer seulement
  l'onglet Changes : supprimer le bloc `ctx-changes` de `layouts/tipunch-native.json` (la bande d'onglets liste les enfants de la pile).

## Replier les colonnes latérales

Deux boutons de la barre du haut masquent ou affichent une colonne : celui de gauche (tout à
gauche) la colonne `sidebar` (Spaces + 01 — Équipe), celui de droite (tout à droite) la colonne
`validation` (03 — Validation). Ils restent visibles quand une colonne est masquée : une colonne
repliée se rouvre toujours à la souris. Sous Papier, le bouton dessine la colonne comme un volet, plein quand la colonne
est affichée et vide quand elle est repliée ; dans l'aspect historique, l'icône est vert citron
quand sa colonne est affichée, grise quand elle est repliée ; l'infobulle et le libellé pour lecteur d'écran disent « Replier »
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

## Le centre d'attention et les notifications (S3)

`ATTENTION · N` dans l'en-tête (tipunch-native) est un bouton : il ouvre le centre d'attention,
un dialogue au-dessus de la fenêtre, de 760 px de large et haut de 85 % de la fenêtre ; sa liste
défile. Faire glisser le coin bas-droit, ou choisir « normale », « large » ou « plein écran » dans
son en-tête, le redimensionne (même mécanisme et mêmes limites que le dialogue des statistiques
plus bas ; la taille dure tant qu'il est ouvert). Un second clic, le « × », Échap ou un clic à côté
du panneau le ferme, et le clavier revient au terminal qui l'avait.

- **Le même compte partout.** L'en-tête, le centre, les marqueurs « ● N en attente » de
  04 — Missions, les métriques et la zone 02 lisent la même liste (`attentionView()` puis
  `attentionCounts()` dans `shared/amw.js`). Des données illisibles ou périmées affichent
  « ATTENTION — », jamais 0.
- **Ordre.** Les éléments généraux (messages du pilote sans mission) d'abord, puis par projet,
  puis par mission, dans l'ordre publié. Sélectionner une mission ne réordonne jamais le centre.
- **Vue de décision.** « Voir la décision → » montre, dans cet ordre : question, recommandation
  du pilote, action attendue (répondre dans le terminal du pilote), puis alternative,
  conséquences et preuves. Les champs absents sont nommés (« Non enregistrées : … »), jamais
  inventés. Les champs viennent de `[[missions.decisions]]` (`question`, `recommendation`,
  `alternative`, `consequences`, `evidence`, `opened_at`).
- **Copier l'id de la décision.** Un clic sur l'id d'une décision (par exemple `D-AW-ATTN-COPY-2`,
  après le libellé « Décision ») copie exactement cet id dans le presse-papiers système et
  affiche « copié » pendant 1,5 s. Cela fonctionne dans la liste et la vue de décision du centre,
  et dans 02 — Attention ; là, le clic n'ouvre pas aussi le pilote. Rien n'est enregistré ni
  envoyé.
- **Durée d'attente.** « en attente depuis … » uniquement depuis le `at` d'un message ou
  l'`opened_at` d'une décision. Le reste n'affiche aucune durée. Un agent bloqué affiche « agent
  bloqué depuis … (état Herdr) », l'heure de son état, pas l'attente du propriétaire.
- **Navigation.** « Répondre au pilote ↗ » donne le focus au terminal du pilote ; « Voir l'agent ↗ »
  à l'agent bloqué ; « Mission » la sélectionne (`amw.selected`) ; « Rapport » / « Validation » la
  sélectionnent et ouvrent cet onglet de contexte. Tous ferment le centre sauf « Mission ».
- **« nouveau ».** Éléments absents de l'écran à la dernière fermeture du centre (mémorisés par
  racine de données, sur cette machine).
- **Notifications.** `tp-brand` est le seul émetteur. À l'apparition d'une nouvelle décision,
  mission bloquée, mission en attente de décision, mission « à toi » ou message du pilote, il
  lève un toast dans l'app (plusieurs nouveautés : un toast groupé). Décisions et missions
  bloquées ou « à toi » : point de la couleur `blocked` (lime dans l'aspect historique, encre d'attention sous Papier), 60 s ; messages : point neutre, durée par défaut (le toast
  livré colore son point selon le niveau : AMW utilise le niveau `error` pour la couleur « blocked »
  et `success` pour le neutre ; le niveau n'a pas d'autre sens). Un
  clic sur le toast ouvre le centre. Chaque élément n'est notifié qu'une fois (clés mémorisées
  par racine de données, conservées au redémarrage) : après un redémarrage, les éléments déjà
  notifiés restent silencieux et seuls ceux ouverts pendant l'arrêt de l'app lèvent un toast
  (groupé s'il y en a plusieurs). La toute première lecture sur une machine enregistre l'arriéré
  sans toast. Si les clés mémorisées sont illisibles, la lecture suivante les réenregistre sans
  toast. Les dialogues d'agent bloqué sont notifiés par Herdr lui-même, pas par
  AMW. Désactiver avec « Notifications d'attention ». Seul `tipunch-native` notifie :
  `tipunch-mission` ne lève aucun toast AMW, comme avant S3. Les toasts restent dans l'app : un toast
  peut expirer pendant que la fenêtre est cachée derrière une autre ; le compteur reste.
- **Limites.** Un toast cliqué alors que le centre est déjà ouvert le ferme (`mod.open` bascule) ;
  un nouveau clic le rouvre. Les toasts s'affichent en bas à droite, où Herdr les place : en
  1280×720, un toast de décision de 60 s recouvre le bas (environ 100 px) de 03 — Validation
  jusqu'à son expiration ou un clic.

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

Une seule vue, toutes les missions publiées :

- Une ligne de synthèse (« 34 critères · 21 OK · 12 à
  faire · 1 en échec · 3 missions sans critères »), puis un bloc par mission publiée : projet ·
  titre, une barre de progression avec « 3/5 OK », puis ses critères (✓ validé, ○ à faire,
  × en échec). La mission suivie vient d'abord, puis les autres par projet, les missions
  `on_hold` en dernier et atténuées. Une mission sans critères tient sur une ligne atténuée
  « aucun critère publié » et compte dans la synthèse.
- Le filtre « À faire » (par défaut) ne montre que les critères à faire ou en échec ; « Tout »
  les montre tous (le choix est mémorisé sur cette machine).

Le comptage, l'ordre et le filtre sont décidés à un seul endroit, `criteriaOverview()` dans
`shared/amw.js` (tests dans `tests/amw.test.mjs`). Depuis S4, le filtre n'a plus de commande
`keys.json` (`tp-evidence.filter` retirée : un seul écouteur de palette pour les mods TiPunch) ; utiliser les boutons.

## Les commandes AMW dans la palette (S4)

La palette native (`Ctrl+Shift+P`, ou « commands » dans la barre d'état de Herdr) liste sept
entrées AMW, groupe « AMW ». Tape `amw` ou un mot de l'intention (`stats`, `pilot`, `blocked`,
`evidence`, `review`, `settings`…) : la recherche floue de Herdr porte sur les titres et les mots
déclarés dans `mods/tp-brand/mod.json`. Requête vide : le groupe AMW vient après ceux de Herdr,
donc mieux vaut chercher que défiler. Il n'y a ni palette AMW, ni moteur de recherche, ni registre
de commandes.

| Entrée | Ce qu'elle fait | Comment |
|---|---|---|
| AMW: Focus Pilot | donne le focus au terminal du pilote ; rien n'est tapé | `tp-brand.pilot` → `agent.focus` sur le pilote vivant ; aucun ou plusieurs → un toast, aucun focus |
| AMW: Running Missions | montre la colonne de gauche (04 — Missions) | `tp-brand.missions` → `layout.show sidebar` |
| AMW: Attention Center | ouvre le centre d'attention (décisions, missions bloquées, messages) | `mod.open tp-attention` ; rappelée, elle ferme le centre (bascule de Herdr) |
| AMW: Mission Validation | montre 03 — Validation | `tp-brand.validation` → `layout.show` + `layout.select` |
| AMW: Mission Report | montre l'onglet Rapport de la mission sélectionnée (rapport, revues = preuves, mission.md) | `tp-brand.report` ; sans mission sélectionnée, l'onglet le dit et un toast invite à en choisir une dans 04 |
| AMW: Statistics | ouvre l'overlay des statistiques | `mod.open tp-stats` ; les compteurs de l'en-tête l'ouvrent aussi |
| AMW: Layout Settings | Réglages › Look (zone Attention, notifications, métriques) | `app.settings {section: look}` |

Les quatre entrées `tp-brand.*` arrivent à un seul écouteur dans `tp-brand`, qui les traduit en
commandes de navigation S3 (`paletteAction()` dans `shared/amw.js`). Dans `tipunch-mission`, elles
affichent seulement le toast « Commande AMW disponible seulement dans le layout TiPunch natif (tipunch-native) ». Les layouts
livrés par Herdr n'ont pas `tp-brand` : ces quatre-là n'y font rien (Herdr journalise « unknown
command ») ; les trois autres fonctionnent.

Absents de la palette, volontairement : Files et Changes (les vues livrées suivent le terminal
focalisé, pas la mission sélectionnée), Find Mission (une entrée de palette ne peut pas demander
d'argument ; sélectionner dans 04 — Missions), Diagnostics (un mod ne peut pas lancer de commande ;
`herdr-app status` et `bin/aw herdr status` dans le terminal du pilote), et toute commande qui
lancerait un agent, écrirait le registre ou répondrait à une décision. Une analyse plus poussée
(missions les plus demandeuses, autonomie par projet…) se demande au pilote, dans son terminal.

Lier une touche (facultatif ; ton `~/.config/herdr-app/keys.json`, toute modification rend le fichier entier tien) :
dans une section `"layout:tipunch-native"`, `"ctrl-alt-s": {"command": "mod.open", "args": {"name": "tp-stats"}}`
ou `"ctrl-alt-p": "tp-brand.pilot"`.

Désactiver les entrées : retirer le tableau `"palette"` de `~/.config/herdr-app/mods/tp-brand/mod.json`
(`install.sh --check` signale alors le fichier modifié ; `install.sh` le remet). Retour arrière
de S4 : réinstaller la version précédente (`git checkout <tag ou commit précédent> -- herdr-app && herdr-app/install.sh`)
ou restaurer la sauvegarde `~/.config/herdr-app/backups/tipunch-<heure>` faite par `install.sh`. L'ancien
installeur ne fait qu'ajouter et mettre à jour des fichiers : `mods/tp-stats` reste donc installé après ce
retour arrière (inutilisé : seules les entrées S4 l'ouvrent) ; le retirer avec `trash ~/.config/herdr-app/mods/tp-stats` (trash-cli).

### Overlay des statistiques

`tp-stats` montre le bloc `stats` que `bin/aw` publie dans `.amw-herdr.json` à chaque publication
(`check`, `ack`, `attention add`, `review-log`, `herdr publish|focus|say`), calculé depuis
`missions.local.toml` et les ledgers de `state/`. Aucun appel de modèle, aucun nouveau fichier,
aucun collecteur.

Taille : faire glisser le coin bas-droit, ou choisir « normale » (760 px, l'ancienne taille),
« large » ou « plein écran » dans l'en-tête ; minimum 760 × 360 px (la fenêtre l'emporte si elle est plus petite ; le contenu défile), au plus la fenêtre moins
12 px ; les graphiques suivent la largeur. Herdr App ne dimensionne un dialogue qu'à son ouverture :
`tp-stats` s'ouvre donc sans cadre sur toute la fenêtre et dessine son propre panneau ; un clic à
côté du panneau, Échap ou × le ferment comme avant. La taille dure tant que le dialogue est ouvert.

- Missions ouvertes, terminées, abandonnées ; missions ouvertes avec « ouverte le <date> (N j) »
  (préfixe date de l'id, au jour près) et la dernière activité enregistrée (instant le plus récent
  des ledgers), jamais une « durée » ; missions par projet.
- Attention humaine depuis `state/attention.local.toml` : sollicitations, minutes estimées et
  observées séparées (« aucune mesure observée » s'il n'y en a pas), par type, semaine ISO et
  projet (les barres montrent les minutes estimées ; les minutes observées sont écrites à côté),
  entrées dont la mission n'est pas au registre, et le ratio à une baseline quand elle nomme une
  mission. L'attention passe avant les missions par projet, pour rester visible en 1366×768.
- L'objectif de 20 % est retiré ([ADR 0017](../docs/adr/0017-proportionate-orchestration.fr.md)) :
  les graphiques ci-dessous restent pour les données passées, et rien de nouveau n'est à
  enregistrer.
- Graphiques d'attention, en premier après les compteurs (`attention.series`, calculé par `bin/aw` ;
  `PathBuilder` natif + `window.paint_path` pour la courbe, barres en div ailleurs ; couleurs des clés
  `chart1`…`chart8` du thème sous Papier (pas d'orange : l'orange signifie une décision), sinon la
  palette de référence dataviz, colonne claire ou sombre choisie d'après le `chrome` du thème) :
  1. minutes hebdomadaires sur tout l'historique (semaines vides conservées sur l'axe), avec
     l'objectif en traits pointillés quand il est calculable : 20 % de la baseline de chaque
     mission qui en a une, réparti uniformément sur les semaines où elle a reçu de l'attention
     (chaque trait centré sur sa semaine, d'une même largeur), à côté des minutes de ces missions,
     un carré vide pour les estimées et un carré hachuré pour les observées, avec « minutes /
     budget » écrit sous chaque semaine (ligne « obj. », deux lignes décalées ou la légende quand les semaines sont serrées) (la comparaison à périmètre égal ; la courbe couvre toutes les
     missions). Les semaines se lisent « S46 », numéros ISO ;
  2. projets avec une mission ouverte : minutes de leurs missions avec baseline, ouvertes ou
     terminées, face au budget (« 9 min / budget 48 min », 20 % de ces baselines), ratio à la
     baseline (« 3,7 % de la baseline (objectif ≤ 20 %) »), et « dérive » en toutes lettres avec
     une icône au-delà de 20 % ; les missions ouvertes sans baseline sont comptées et sommées,
     jamais dotées d'un ratio ;
  3. part de chaque projet dans l'attention de la semaine (les parts totalisent 100 % ; six
     projets par minutes totales, puis « autres » en neutre plein et « hors registre » en neutre
     détouré à l'encre du texte (cadre en tirets quand il est observé) ; le
     projet en tête de la semaine est écrit en toutes lettres) ;
  4. minutes par type et par semaine, une couleur fixe par type (« installation », rare, prend le
     neutre détouré, « autre type » le neutre plein).
  Les minutes estimées sont pleines, les observées hachurées : jamais dans la même marque. Un bloc
  `stats` publié par un `bin/aw` plus ancien garde toutes les sections texte et indique que les
  graphiques demandent une republication.
- Décisions ouvertes, tentatives de revue par type de relecteur, workers vivants (état Herdr).
- Sans source fiable, une métrique affiche « indisponible » et la raison : missions abandonnées
  (pas de tel statut), durée moyenne des missions terminées (pas d'horodatage d'ouverture ni de
  clôture), attente des décisions closes, consommation IA. Un ledger illisible donne
  « Statistiques indisponibles » et la raison ; le reste des données des panneaux est publié.

## Versions Herdr

| Composant | Version utilisée (vérifiée le 2026-12-04) | Vérifier |
|---|---|---|
| Herdr App | 0.1.20 | `herdr-app --version` |
| herdr-core (`hc`) | 0.1.23 | `hc --version`, `hc server status` |
| Herdr TUI (repli) | 0.9.5 | `herdr --version` |

Les mods n'utilisent que l'API de mods de Herdr App 0.1.20 (`herdr.d.ts`, `gpui-kit.d.ts` dans
`~/.config/herdr-app/`) : `palette` dans `mod.json` (≥ 0.1.18), `options` de layout et mode `bare`
des mods livrés `files` / `changes` (≥ 0.1.19). Les versions plus anciennes ne sont pas prises en charge.

**Mettre à jour Herdr.** Herdr App se met à jour à sa fermeture ou à son redémarrage (pas de
désactivation). Avant de le laisser redémarrer sur une nouvelle version : lire son changelog pour
les changements de l'API des mods, puis dans une copie isolée (`HERDR_APP_HOME=<tmp> env -i …`,
jamais la fenêtre live) lancer `herdr-app/install.sh`, `herdr-app check` sur chaque mod `tp-*`,
`node --test tests/` et une capture `herdr-app shot`. Après la mise à jour : `herdr-app --version`,
`herdr-app status` (`errors: []`), `herdr-app/install.sh --check` (0 écart). Les terminaux
survivent au redémarrage de l'app (herdr-core les garde).

**Revenir en arrière.** Layout : `herdr-app do layout.switch --name tipunch-mission` (immédiat,
rien n'est retiré). Mods : `git checkout <commit précédent> -- herdr-app && herdr-app/install.sh`
(l'installeur sauvegarde ce qu'il remplace dans `<home>/backups/tipunch-<heure>/` et ne supprime
rien ; les mods ajoutés ensuite, comme `tp-stats`, restent installés jusqu'à
`trash ~/.config/herdr-app/mods/<nom>`).

## Capacités natives utilisées, et extension

Ce que les layouts prennent à Herdr App au lieu de le construire (preuve par capacité dans la
validation globale du 2026-12-04) :

| Besoin | Capacité native |
|---|---|
| Fichiers et diff du dossier qui a le focus | mods livrés `files` et `changes` en mode `bare` |
| Onglets de contexte | `stack` + `layout.select`, `tp-tabs` ne fait que les nommer |
| Afficher ou masquer zones, notifications, métriques | `options` de layout + `set` (« AMW: Layout Settings » ouvre `app.settings`) |
| Dialogues (centre d'attention, statistiques) | overlays `mod.open` |
| Toasts avec action | `notify` |
| Commandes | entrées `palette` dans `mod.json`, un seul écouteur `nextCommand` dans `tp-brand` |
| Rendu du rapport | `TextView.markdown` |
| Copier l'id d'une décision | `cx.write_to_clipboard` au clic (comme `machine-add` livré) |
| Sélection partagée entre panneaux ; éléments vus | `setShared` ; `localStorage` |
| États et durées des agents | `agents()`, `AgentInfo.since` ; `agent.focus` pour aller à un terminal |
| Tests isolés, captures, diagnostic | `HERDR_APP_HOME`, `herdr-app shot`, `herdr-app status` |

Pour étendre la fenêtre, suivre l'ADR 0016 (Natif d'abord — étendre ensuite — construire en
dernier) : chercher d'abord une capacité native dans le changelog de Herdr App et `herdr.d.ts`,
la réutiliser ou l'adapter légèrement, et n'écrire un nouveau mod que pour ce qui manque. Un mod
lit `.amw-herdr.json` et les labels `amw.*` via `shared/amw.js`, n'écrit aucun fichier, registre
ni label, et est installé par `install.sh` (l'ajouter au JSON du layout ; pour une entrée de
palette, l'ajouter à `tp-brand/mod.json` et à `paletteAction()`). Candidats non encore démontrés :
`hc events`, notifications bureau, gestionnaires de liens `link.js`, entrées de palette avec argument.

## Limites connues

- Files et Changes suivent le terminal qui a le focus, pas la mission choisie ; 05 — Contexte
  nomme le dossier montré et propose « Voir l'exécuteur ».
- L'onglet Changes est le mod livré : il peut indexer et commiter dans le dépôt affiché
  (décision du propriétaire S2-D2 : gardé, risque documenté). Retirer le bloc `ctx-changes` pour l'enlever.
- Les notifications sont des toasts dans l'app ; les mods n'envoient aucune notification bureau.
- Seules les 10 missions closes les plus récentes sont publiées (`closed`) : le rapport d'une
  mission close plus ancienne n'est plus accessible depuis la fenêtre ; ouvrir le fichier
  directement. On atteint une mission close par la mission suivie du pilote ou la dernière
  sélection (04 ne liste que les missions ouvertes). 05 — Contexte ne peut pas comparer
  Files/Changes au dossier d'une mission close.
- Les rechargements et changements de layout journalisent des avertissements « stranded script
  tasks » (mods livrés et l'unique écouteur de palette de `tp-brand`) ; ils sont sans effet.
- À 1366×768 et moins, le bas de 01 — Équipe est coupé sans repère.
- Le temps d'attente d'une décision demande `opened_at` ; son heure de clôture est écrite dans le
  texte de `status`, donc l'attente des décisions closes n'est pas calculée.

## Ce que les panneaux ne font pas

- Le centre d'attention n'enregistre aucune réponse et ne change aucune décision : le
  propriétaire répond dans le terminal du pilote, le pilote met le registre à jour. Ses seules
  commandes sont `agent.focus`, `layout.show`, `layout.select`, `closeOverlay`, la sélection
  `amw.selected`, l'effacement de `amw.attention.pick` (la décision qu'un autre appelant lui a
  demandé de montrer) et, au moment de « Détacher », `amw.detached.pick` (l'élément sur lequel
  s'ouvre sa fenêtre détachée). Ces étapes de navigation sont exportées par `shared/amw.js`
  (`focusPilotCommand`, `focusAgentCommand`, `contextCommands`, `selectMissionWrite`,
  `pickDecisionWrite`, `runCommands`) pour être réutilisées ; un test vérifie que chaque `run()` des `tp-*` est une commande de navigation
  et que seul `tp-brand` notifie.
- Sélectionner une mission (tipunch-native) ne change que l'état d'interface de Herdr (`amw.selected`), jamais un label, un fichier ni le registre. Aucun mod `tp-*` n'exécute `hc`, `send` ni `keys`, et `exec` a une seule exception (décision pilote D-S0-1) : `launchWindow()` dans `shared/amw.js`, appelée par « Détacher ↗ » / « Rattacher » dans tp-attention et tp-stats, lance un `sh -c` fixe construit uniquement à partir de sa table `DETACHED` et du dossier de l'app, jamais de `.amw-herdr.json` ni d'une saisie. Avant un détachement, il copie aussi l'apparence de la fenêtre principale dans le dossier de la fenêtre détachée (`LOOK_SYNC`, décisions pilote PD-5 et PD-12) : l'`appearance` de `settings.json` et le thème choisi pour le layout AMW de la fenêtre principale (`layouts/.state/<layout>.json` → `theme`), chacun retiré quand la fenêtre principale n'en a pas. jq lit ces fichiers comme des données, rien n'en passe dans le texte de la commande, et aucune étape ne bloque le démarrage. `tests/amw-s2.test.mjs` vérifie que c'est le seul `exec`. Ce garde-fou empêche un usage accidentel d'`exec` ; ce n'est pas un bac à sable contre du code écrit pour le contourner (contournement connu : des délimiteurs de commentaire dans une chaîne), donc la revue de chaque diff reste le contrôle (décision du propriétaire D-F2).
- Connu, préexistant : la bande `tabs` livrée affiche des boutons « Files » / « Changes » quand `workspace.panels` les active ; ces layouts n'ont pas de nœud `panel`, un clic ne fait que deux toasts d'erreur.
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
| « Mission suivie … absente » | mission non publiée : close et plus ancienne que les 10 dernières (`closed`), ou pas encore publiée | `bin/aw herdr publish` ; ouvrir directement un rapport plus ancien |
| Aucun critère | `[[missions.criteria]]` absent | les ajouter, puis `bin/aw check` |
| Erreur dans un panneau | `herdr-app status` → `errors` | `herdr-app/install.sh --check`, puis réinstaller |
| Panneau vide ou figé après une mise à jour | `herdr-app --version` ; `journalctl --user -b \| grep -i herdr-app` (lignes ERROR / panic) | « Versions Herdr » ci-dessus ; revenir au layout avec `layout.switch --name tipunch-mission` |
| Une entrée `AMW:` de la palette ne fait qu'un toast | le layout actif (`herdr-app status` → `layout`) | les quatre entrées à écouteur ne fonctionnent que dans `tipunch-native` |
