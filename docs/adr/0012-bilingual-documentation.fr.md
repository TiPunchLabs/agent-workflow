# 0012. Chaque document versionné existe en anglais et en français

🇬🇧 [English](0012-bilingual-documentation.md) | 🇫🇷 **Français**

- Statut : Acceptée
- Date : 2026-11-20 (règle du propriétaire)

## Contexte

Le dépôt est public et documenté en anglais, alors que le propriétaire travaille en français. Le
`README.md` public a reçu un jumeau français le 2026-11-16 ; `CLAUDE.md` et `AGENTS.md` étaient
en anglais seul jusqu'au 2026-11-20.

## Décision

- Chaque `.md` versionné existe en anglais (`<name>.md`, par défaut, fait foi) et en français
  (`<name>.fr.md`, complément).
- Les deux portent, juste sous le H1, le sélecteur de drapeaux
  `🇬🇧 **English** | 🇫🇷 [Français](<name>.fr.md)` (fichier français :
  `🇬🇧 [English](<name>.md) | 🇫🇷 **Français**`).
- Toute modification d'un doc anglais met à jour son jumeau français dans le même changement ; un
  nouveau doc est créé en paire. Les rapports locaux, revues et artefacts de mission ne sont pas
  concernés.

## Alternatives envisagées

- Documentation en anglais seul (l'état de `CLAUDE.md` et `AGENTS.md` avant le commit `1317421`).

## Conséquences

- Le fichier anglais est celui que Claude Code charge (`CLAUDE.md`) ; le jumeau français est une
  traduction de référence.
- Chaque modification de doc touche deux fichiers ; ce dossier ADR suit la règle.

## Sources

- Introduction de `CLAUDE.md` (« owner rule 2026-11-20 ») ; note de `CLAUDE.fr.md` sous le H1.
- Commits `78ebfbe` (2026-11-16, README en anglais et en français) et `1317421` (2026-11-20).
