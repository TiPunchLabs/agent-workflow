# 0004. Piloter les agents via Herdr, pas par copier-coller

🇬🇧 [English](0004-drive-agents-through-herdr.md) | 🇫🇷 **Français**

- Statut : Acceptée
- Date : 2026-11-14 (premier commit qui l'enregistre)

## Contexte

Piloter des agents de code à la main, c'est copier des prompts entre terminaux, relire de longs
journaux et se souvenir de quel agent travaille sur quoi.

## Décision

Les agents tournent dans des terminaux Herdr persistants. Le pilote les démarre, vérifie leur
état, leur envoie des prompts et lit leur écran par la CLI Herdr, jamais par copier-coller. Avant
toute passation, `bin/aw agent-check` vérifie le type d'agent, le dossier de travail et l'état ;
un agent `working`, `blocked` ou `unknown` ne reçoit rien. Le pilote ne répond jamais lui-même à
un dialogue de confiance, de permission, de hooks ou de bac à sable, et ne renvoie jamais un
prompt à l'aveugle après un délai dépassé.

## Alternatives envisagées

- Copier les prompts entre terminaux à la main (la situation que la station devait supprimer).

## Conséquences

- Les sessions d'agents persistent et peuvent être détachées et rattachées depuis n'importe quel
  terminal ; les agents sont adressés par leur nom.
- `bin/aw agent-check` ne valide que les agents `claude` et `codex`.
- La fenêtre a évolué ensuite : un onglet par agent
  ([0011](0011-one-tab-per-agent-with-labels.fr.md)), puis Herdr App par défaut
  ([0013](0013-herdr-app-default-window-label-roles.fr.md)).

## Sources

- `README.md`, « Why » et « Herdr features this station relies on » (« The pilot uses it instead
  of copy-paste »).
- `CLAUDE.md` §4 ; commit `35357f4` (2026-11-14).
