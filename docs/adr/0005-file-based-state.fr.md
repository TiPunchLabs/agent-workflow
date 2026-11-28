# 0005. État en fichiers : registres locaux, modèles versionnés, registres en ajout seul

🇬🇧 [English](0005-file-based-state.md) | 🇫🇷 **Français**

- Statut : Acceptée
- Date : 2026-11-14 (premier commit qui l'enregistre)

## Contexte

Les missions s'étalent sur plusieurs sessions, agents et redémarrages. Un agent redémarré, ou un
autre, doit reprendre là où le précédent s'est arrêté, et une version d'artefact ne doit jamais
être relue ou relancée deux fois.

## Décision

- Tout l'état de reprise vit dans des fichiers texte : registres TOML (`projects.local.toml`,
  `missions.local.toml`) et artefacts Markdown. Le registre tient des pointeurs et l'état de
  reprise ; `mission.md`, `report.md` et `review-N.md` restent dans le dossier de mission du
  projet.
- Les registres sont locaux à la machine et ignorés par git, car ils contiennent des chemins
  absolus et des identifiants de panneaux et de sessions. Des modèles versionnés
  `*.example.toml` documentent leur schéma.
- Les registres de `state/` sont en ajout seul. `bin/aw ack` enregistre chaque version d'artefact
  traitée par son sha256 dans `state/transitions.local.toml` ; un artefact déjà acquitté avec le
  même sha256 renvoie `ALREADY_HANDLED` (code 3) et n'est plus jamais relu ni relancé. Les
  tentatives de revue vont dans `state/reviews.local.toml` (`bin/aw review-log`).
- Les registres s'éditent à la main, puis se valident avec `bin/aw check` ; une entrée valide
  n'est jamais écrasée.

## Conséquences

- Un agent redémarré, ou un autre, reprend là où le précédent s'est arrêté.
- Chaque machine crée ses propres `*.local.toml` depuis les modèles ; `bin/aw` ne développe ni `~`
  ni les variables d'environnement, donc les chemins sont absolus.
- Les données générées pour la fenêtre (`.amw-herdr.json`) suivent la même règle : écrites par
  `bin/aw` seulement ([0013](0013-herdr-app-default-window-label-roles.fr.md)).

## Sources

- `docs/architecture.md`, « Where state lives » et « Design choices ».
- `CLAUDE.md` §0 et §4 (`ALREADY_HANDLED`) ; commentaire de `.gitignore` sur l'état local du
  pilote.
- `README.md` (« Everything needed to resume lives in plain files », « Setup details »).
- Commit `35357f4` (2026-11-14) ; ligne des modèles dans `CLAUDE.md` ajoutée par `02b5e33`
  (2026-11-16).
