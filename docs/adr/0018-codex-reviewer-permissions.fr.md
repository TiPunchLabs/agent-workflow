# 0018. Le relecteur Codex n'écrit que sa revue et demande au propriétaire

🇬🇧 [English](0018-codex-reviewer-permissions.md) | 🇫🇷 **Français**

- Statut : Acceptée
- Date : 2026-12-30

## Contexte

Les relecteurs démarrés avec `--sandbox workspace-write` pouvaient écrire dans tout le dossier de
travail, et dans le projet relu via `--add-dir` : les sources, les critères et le rapport qu'ils
jugent. Quand la revue appartenait à un dossier hors de ces racines, son écriture levait un dialogue
de permission. Depuis Codex 0.180.0, les sessions de relecture enregistrées tournaient aussi avec
`approvals_reviewer = auto_review`, où un agent répond aux demandes de permission. Cela contredit la
règle selon laquelle seul le propriétaire y répond.

## Décision

- `bin/aw herdr launch` fixe les permissions de chaque relecteur Codex avec un profil de permissions
  Codex : tout lire, n'écrire que dans `<mission>/reviews/` et le brouillon `/tmp/codex-review/`,
  pas de réseau.
- Il impose `approvals_reviewer = "user"` et `--ask-for-approval on-request`, quoi que dise le
  registre. Seule une courte liste d'options sans danger (dossier, modèle, raisonnement,
  contrôle de mise à jour) est acceptée ; tout le reste est refusé, y compris les options que Codex
  ajouterait plus tard. Les anciennes options de bac à sable d'un registre sont retirées.
- Le profil reçoit un nouveau nom à chaque lancement : Codex fusionne les profils de même nom de ses
  fichiers de configuration, ce qui pourrait élargir un nom fixe.
- Les revues sont écrites dans `<mission>/reviews/review-N.md`. Les revues à côté de `report.md`
  restent lisibles.
- Un relecteur Codex ne lance jamais de commande `hc` ni `herdr` ; le pilote surveille le fichier de
  revue.

## Alternatives envisagées

- Ajouter le dossier de la mission avec `--add-dir` : rejeté, le relecteur pourrait alors modifier
  les critères et le rapport de l'exécutant.
- Accepter `auto_review` : rejeté par le propriétaire, cela cache les demandes au lieu de les
  supprimer.

## Conséquences

- Le profil limite les commandes lancées dans le bac à sable. Les enveloppes pré-autorisées
  ([0015](0015-installed-trusted-reviewer-wrappers.fr.md)) s'exécutent toujours hors de celui-ci,
  selon leurs propres règles.
- Un relecteur démarré à la main, ou par la procédure d'un projet, reçoit les mêmes arguments
  (`bin/aw herdr launch … --dry-run` les affiche). Une procédure qui attend la revue ailleurs en
  reçoit une copie faite par le pilote
  ([comment faire](../architecture.fr.md#une-procédure-de-projet-qui-démarre-codex-elle-même)).
- Codex charge toujours la configuration du propriétaire et celle des projets de confiance : leurs
  serveurs MCP et leurs hooks s'exécutent hors de ce profil.

## Sources

- `bin/aw` (`codex_review_args`), `tests/test_aw_herdr.py` ; `CLAUDE.md` §4c ; `AGENTS.md`, règles 3
  et 9.
- Comportement de Codex 0.180.0 vérifié le 2026-12-30 dans un dépôt jetable (mission
  `2026-12-30-light-02-adaptive`, preuve locale).
