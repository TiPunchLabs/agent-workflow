# 0011. Un onglet par agent de mission, étiqueté avec rôle, projet et sujet

🇬🇧 [English](0011-one-tab-per-agent-with-labels.md) | 🇫🇷 **Français**

- Statut : Acceptée
- Date : 2026-11-20 (décision du propriétaire)

## Contexte

Les agents tournent dans Herdr ([0004](0004-drive-agents-through-herdr.fr.md)). Les premières
règles démarraient chaque nouvel exécutant ou relecteur dans un panneau scindé de l'onglet
courant, étiqueté avec son seul rôle (par exemple `EXÉCUTION — <project id>`).

## Décision

- Un nouvel agent obtient un nouvel onglet, jamais un panneau scindé : un onglet par agent de
  mission, son panneau racine contient l'agent.
- Chaque étiquette d'onglet dit d'un coup d'œil qui travaille sur quoi :
  `<RÔLE> — <project id> · <sujet de mission>`, en français, le sujet en 2 à 4 mots simples. Le
  même texte étiquette l'onglet et son panneau ; l'onglet est renommé quand son rôle ou sa mission
  change.
- Les onglets temporaires (exécutant, relecteur, relecteur de secours) ne sont fermés que par le
  workflow qui les a créés, dans les conditions de `CLAUDE.md` §4a.

## Alternatives envisagées

- Scinder un panneau au chemin du projet pour chaque nouvel agent, étiqueté avec son seul rôle (la
  règle du commit `35357f4`, remplacée le 2026-11-20).

## Conséquences

- Les anciens agents encore dans un panneau scindé se ferment avec `herdr pane close`.
- Dans Herdr App, `bin/aw herdr launch` applique la même règle d'onglet et d'étiquette
  ([0013](0013-herdr-app-default-window-label-roles.fr.md)).

## Sources

- `CLAUDE.md` §4 (« New agent = new tab, never a split (owner decision 2026-11-20) ») et §4a
  (« owner rule 2026-11-20 »).
- Commit `35357f4` (2026-11-14) : règle `herdr pane split` ; commit `1317421` (2026-11-20,
  « docs: open agents in labelled tabs and ship every doc in English and French »).
