# 0001. Consigner les décisions d'architecture

🇬🇧 [English](0001-record-architecture-decisions.md) | 🇫🇷 **Français**

- Statut : Acceptée
- Date : 2026-11-28

## Contexte

`CLAUDE.md` et `AGENTS.md` énoncent les règles de fonctionnement actuelles d'Agent Mission
Workflow : ce que le pilote, les exécutants et les relecteurs doivent faire. Ils disent rarement
pourquoi, et certaines règles en ont remplacé d'autres (le rôle de pilote, les panneaux scindés,
la fenêtre par défaut). Un nouveau venu ou un agent redémarré qui se demande « pourquoi est-ce
ainsi ? » doit fouiller l'historique git. Le propriétaire a demandé le 2026-11-28 un dossier ADR
complété « avec pertinence ».

## Décision

- Les décisions d'architecture et de processus sont consignées dans
  `docs/adr/NNNN-kebab-slug.md`, numérotées à partir de `0001` sans trou, listées dans
  [`README.fr.md`](README.fr.md).
- Format (style Michael Nygard allégé) : `# NNNN. Titre`, puis Statut, Date, Contexte, Décision,
  Alternatives envisagées, Conséquences, Sources.
- Statut : `Acceptée`, `Remplacée par NNNN` ou `Obsolète`. Un ADR qui en remplace un autre indique
  `Remplace NNNN`. Le texte de décision d'un ADR accepté n'est pas réécrit ; un nouvel ADR le
  remplace.
- Date : la date à laquelle la décision a été prise, d'après sa trace. Si la trace n'a pas de date
  exacte, la date du premier commit qui l'enregistre, et l'ADR le précise.
- Chaque affirmation renvoie à un fichier versionné, un commit ou une règle datée du propriétaire,
  listés sous Sources. « Alternatives envisagées » n'apparaît que si une trace nomme l'alternative.
- Une décision n'obtient un ADR que si elle change la façon dont le système est construit ou
  exploité, avait une alternative plausible et a une trace. Les rappels opérationnels restent
  dans `CLAUDE.md`.
- Chaque ADR existe en anglais et en français, comme tout document versionné de ce dépôt
  ([0012](0012-bilingual-documentation.fr.md)).

## Conséquences

- `CLAUDE.md` et `AGENTS.md` restent les règles de fonctionnement qui font foi ; les ADR les
  expliquent et ne les remplacent pas.
- Ajouter un ADR : prendre le numéro suivant, reprendre le format ci-dessus, écrire le jumeau
  français, ajouter une ligne à l'index dans les deux langues.

## Sources

- Demande du propriétaire, 2026-11-28 (mission `2026-11-28-adr`).
- `CLAUDE.md` (règle du propriétaire du 2026-11-20 sur la documentation bilingue).
- Historique des règles remplacées : `git log` (commits `35357f4`, `1317421`, `22adce6`).
