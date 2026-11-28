# Layout TiPunch Mission pour Herdr App

🇬🇧 [English](README.md) | 🇫🇷 **Français**

La fenêtre Herdr App de l'Agent Mission Workflow : qui pilote, quels exécutants et relecteurs
travaillent sur quelle mission, la décision en attente, les critères d'acceptation et leurs
preuves, et le journal de mission. Tout vient des registres du workflow : les labels des
terminaux herdr-core écrits par `bin/aw herdr …` et `.amw-herdr.json` généré par `bin/aw`.

```
┌ TiPunch Labs / Herdr ───────────────────────────────────────────────────────────┐
│ Spaces       │ 02 — MISSION  titre · id · statut          │ 03 — VALIDATION     │
│ 01 — ÉQUIPE  │ DÉCISION ATTENDUE · D1 (décisions ouvertes)│ ✓ / ○ / × critères  │
│ Pilote · 1   │ OUVRIR LE PILOTE ↗                         │ preuves             │
│ Workers · n  ├────────────────────────────────────────────┤ journal (AUDIT.md,  │
│ Revue · n    │ onglets + terminal actif (JetBrains Mono 14)│ 60 dernières lignes)│
│ À affecter   │                                            │                     │
└──────────────┴────────────────────────────────────────────┴─────────────────────┘
```

## Contenu

| Chemin | Rôle |
|---|---|
| `layouts/tipunch-mission.json` | le layout (couleurs, interface Space Grotesk, terminaux JetBrains Mono 14) |
| `mods/tp-brand` | barre du haut : logo, Space Grotesk (OFL) |
| `mods/tp-team` | 01 — Équipe : agents groupés par `amw.role` ; un clic sur une carte affiche son terminal |
| `mods/tp-decision` | 02 — Mission : mission active, décisions ouvertes, boutons pilote et « Répondre » |
| `mods/tp-evidence` | 03 — Validation : critères et journal de la mission active |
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

## Branchement (fait par le pilote)

```bash
bin/aw herdr pilot                 # in the pilot's own terminal ($HC_TERMINAL_ID)
bin/aw herdr focus <mission id>    # what the panels show; --none for the empty state
bin/aw herdr launch exec-foo --role worker --mission <id> --subject "two words"
bin/aw herdr status
```

Labels : `amw.role` (`pilot` | `worker` | `reviewer`), `amw.name`, `amw.mission`, et sur le
pilote `amw.root` (le dossier qui contient `.amw-herdr.json`). Règles complètes : `CLAUDE.fr.md` §4c.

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
| « Aucune mission active » | `hc get <pilote> --json` → `amw.mission` | `bin/aw herdr focus <id>` |
| « Mission absente … » | mission en `status = "done"` ou non publiée | `bin/aw herdr publish` |
| Aucun critère | `[[missions.criteria]]` absent | les ajouter, puis `bin/aw check` |
| Erreur dans un panneau | `herdr-app status` → `errors` | `herdr-app/install.sh --check`, puis réinstaller |
