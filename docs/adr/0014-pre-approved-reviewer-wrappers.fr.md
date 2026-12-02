# 0014. Enveloppes pré-autorisées pour le relecteur Codex

🇬🇧 [English](0014-pre-approved-reviewer-wrappers.md) | 🇫🇷 **Français**

- Statut : Remplacée par [0015](0015-installed-trusted-reviewer-wrappers.fr.md)
- Date : 2026-11-28

## Contexte

Le relecteur relance les contrôles peu coûteux sur la version nommée (règle 2 d'`AGENTS.md`) et
n'élargit jamais ses propres permissions (règle 6). Les suites de tests, les conteneurs jetables
et le nettoyage du brouillon demandent des commandes que le bac à sable Codex n'autorise pas sans
une demande au propriétaire.

## Décision

- `bin/review-tools/` contient trois enveloppes, chacune validant ses propres arguments :
  `aw-review-pytest` (hors ligne, sans réseau, brouillon sous `/tmp/codex-review/<name>`),
  `aw-review-docker` (image locale en liste blanche seulement, `--rm --network none` forcés,
  montages en lecture seule seulement), `aw-review-trash` (seulement dans `/tmp/codex-review/`).
- Un modèle de règles Codex, `bin/review-tools/aw-review.rules`, autorise exactement ces
  enveloppes (et les listages Docker en lecture seule) sans demande. Il s'installe dans
  `~/.codex/rules/` avec le chemin absolu du dépôt substitué.
- Tout le reste demande toujours au propriétaire.

## Conséquences

- Les revues peuvent lancer tests et conteneurs sans interrompre le propriétaire, dans des
  limites fixes.
- Les règles portent sur des chemins absolus : chaque machine installe sa propre copie depuis le
  modèle.

## Sources

- Règles 2, 6 et 8 du relecteur dans `AGENTS.md` ; en-tête de `bin/review-tools/aw-review.rules`.
- Commit `0c1f18e` (2026-11-28, « feat(review): pre-approved Codex reviewer wrappers and rules
  template »).
