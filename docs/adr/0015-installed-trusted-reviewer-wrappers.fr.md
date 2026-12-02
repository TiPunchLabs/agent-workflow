# 0015. Les enveloppes du relecteur s'exécutent en copies installées de confiance

🇬🇧 [English](0015-installed-trusted-reviewer-wrappers.md) | 🇫🇷 **Français**

- Statut : Acceptée
- Date : 2026-12-02
- Remplace : [0014](0014-pre-approved-reviewer-wrappers.fr.md)

## Contexte

[0014](0014-pre-approved-reviewer-wrappers.fr.md) autorisait les enveloppes du relecteur à leur
chemin dans le dépôt. Une règle Codex `allow` exécute la commande hors du bac à sable, et le dépôt
est une racine inscriptible par le relecteur : un Codex confiné pouvait modifier une enveloppe, ou
un outil trouvé par `PATH`, et obtenir une exécution sur l'hôte sans demande. La revue Codex de la
mission `2026-12-02-codex-signal` (évaluation de sécurité) l'a relevé pour `aw-review-pytest`,
`aw-review-docker` et `aw-review-trash` ; cette mission avait déjà déplacé `aw-review-signal` vers
une copie installée.

## Décision

- `bin/review-tools/` contient les sources de quatre enveloppes, chacune validant ses arguments :
  `aw-review-pytest`, `aw-review-docker`, `aw-review-trash`, `aw-review-signal`.
- Codex n'exécute que leurs copies installées dans `~/.local/libexec/agent-workflow/` (0755), hors
  de toute racine inscriptible par le relecteur. Chaque copie est autonome :
  `#!/usr/bin/python3 -I`, environnement fixe, outils par chemin absolu résolu à l'installation,
  aucun code du dépôt. Les chemins de travail sous `/tmp/codex-review/` (inscriptible par le
  relecteur) sont ouverts sans suivre les liens symboliques.
- `aw-review-pytest` lance les tests dans une boîte bwrap : tous les espaces de noms isolés (pas de
  réseau), système de fichiers en lecture seule, `/tmp`, `/run` et dossier personnel privés (seuls
  `~/Workspace` et les dossiers de uv réapparaissent, en lecture seule), seul le dossier de travail
  du lancement est inscriptible.
- `aw-review-docker` ne transmet jamais la source d'un volume : dockerd la résout après le contrôle
  de l'enveloppe, et le relecteur peut l'échanger entre-temps. Chaque source est copiée (aucun lien
  symbolique suivi, sockets, périphériques et FIFO refusés, taille plafonnée) dans un instantané
  neuf sous `~/.cache/agent-workflow/docker-snapshots/`, monté en lecture seule et supprimé après
  l'exécution.
- Le modèle de règles `bin/review-tools/aw-review.rules` n'autorise que les chemins installés ;
  les chemins du dépôt sont des exemples `not_match`. Une seule commande installe les quatre
  copies et les règles : `bin/review-tools/install`.
- Tout le reste demande toujours au propriétaire.

## Conséquences

- Modifier la source d'une enveloppe ne change rien tant qu'elle n'est pas réinstallée depuis une
  copie de confiance du dépôt.
- Mettre à jour `uv`, `hc`, `bwrap`, `docker` ou `trash` impose une réinstallation (chemins absolus).
- Le code de test tourne toujours sous l'utilisateur du propriétaire. Il voit le système en lecture
  seule et, du dossier personnel, seulement `~/Workspace` et les dossiers de uv ; il n'écrit que
  dans son dossier de travail. Un socket Unix placé dans `~/Workspace` resterait joignable.
- Un conteneur voit une copie de ses volumes prise au démarrage, pas les fichiers vivants.

## Sources

- `bin/review-tools/` (enveloppes, `install`, `aw-review.rules`) ; `AGENTS.md` règle 8.
- Mission `agent-workflow/2026-12-02-codex-wrappers` ; review-1 de la mission
  `agent-workflow/2026-12-02-codex-signal`, section « Security assessment ».
