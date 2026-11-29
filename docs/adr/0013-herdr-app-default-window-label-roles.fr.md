# 0013. Herdr App est la fenêtre de pilotage par défaut ; les rôles viennent des étiquettes de terminal

🇬🇧 [English](0013-herdr-app-default-window-label-roles.md) | 🇫🇷 **Français**

- Statut : Acceptée
- Date : 2026-11-28

## Contexte

Le propriétaire a besoin de voir dans une seule fenêtre qui pilote, quels workers et relecteurs
travaillent sur quelle mission, la décision en attente, les critères d'acceptation avec leurs
preuves et le journal de mission. Une telle fenêtre doit montrer les propres enregistrements du
workflow, pas des suppositions.

## Décision

- Depuis le 2026-11-28, le pilote tourne dans Herdr App avec le layout `tipunch-mission`
  (`herdr-app/`, installé par `herdr-app/install.sh`). Herdr TUI reste disponible en repli.
- Les rôles viennent uniquement des étiquettes de terminal herdr-core écrites par `bin/aw herdr` :
  `amw.role` (`pilot`, exactement un ; `worker` ; `reviewer`), `amw.name`, `amw.mission`, et
  `amw.root` sur le pilote. Sans étiquette : « À affecter » ; aucun pilote vivant ou plusieurs :
  « Pilote · 0 ».
- Les données des panneaux viennent de `.amw-herdr.json`, généré par `bin/aw` (`check`, `ack`,
  `herdr publish`), ignoré par git et jamais édité à la main.
- Workers et relecteurs se lancent avec `bin/aw herdr launch`, qui prend l'argv dans les registres
  et applique la règle d'onglet et d'étiquette ([0011](0011-one-tab-per-agent-with-labels.fr.md)).

## Alternatives envisagées

- Herdr TUI comme fenêtre du pilote (le dispositif jusqu'au 2026-11-28, gardé en repli).
- Déduire les rôles d'un nom de modèle, d'un nombre d'agents, d'un nom d'onglet ou du dossier de
  l'espace : rejeté, car un Claude seul peut être un worker et le dossier de l'espace peut ne pas
  être le projet.

## Conséquences

- La fenêtre montre toujours l'état du registre ; les panneaux ne renomment jamais d'onglet et
  n'écrivent aucun fichier.
- Un pilote redémarré dans un nouveau terminal doit relancer `bin/aw herdr pilot`.
- `hc send` enveloppe le texte dans `<hc from=…>`, donc les commandes slash se tapent avec
  `hc keys`.

## Sources

- `CLAUDE.md` §4 et §4c ; `herdr-app/README.md` ; `README.md`, « Herdr App window (default) ».
- `docs/architecture.md`, « Design choices ».
- Commits `22adce6`, `54d004c`, `8302342` (2026-11-28) et `69068c3` (2026-11-28, « docs: document
  Herdr App as the default pilot window »).
