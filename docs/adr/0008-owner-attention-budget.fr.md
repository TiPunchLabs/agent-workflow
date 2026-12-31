# 0008. Budget d'attention du propriétaire : au plus 20 % de la référence

🇬🇧 [English](0008-owner-attention-budget.md) | 🇫🇷 **Français**

- Statut : Remplacée par [0017](0017-proportionate-orchestration.fr.md)
- Date : 2026-11-14 (premier commit qui l'enregistre)

## Contexte

La station existe pour réserver l'attention du propriétaire aux décisions qui comptent. Sans
mesure, elle ne peut pas dire si une mission a coûté au propriétaire plus que faire le travail
directement.

## Décision

- Cible : le temps actif du propriétaire par mission reste ≤ 20 % de la référence (faire le
  travail sans le workflow), fixée par `attention_budget_ratio = 0.20`.
- Après chaque interaction avec le propriétaire, le pilote note les minutes avec
  `bin/aw attention add <mission> <kind> <minutes>` (`--estimated` si non chronométré). Le temps de
  calcul et d'attente ne compte jamais. `bin/aw attention summary` donne le ratio.
- Chaque question, relais ou relecture que provoque le pilote compte : il prépare tout ce qui est
  déjà autorisé avant de demander, et ne demande jamais au propriétaire de copier un rapport, de
  router un prompt ou de lire un journal entier.
- Au-delà de 20 % : nommer l'étape à automatiser ou la décision à grouper ; garder les validations
  nécessaires.

## Conséquences

- L'interface du propriétaire tient en deux phrases (« Fais-moi le point », « Reprends la
  mission »), et les décisions sont groupées, chacune avec une recommandation et une alternative
  concrète.
- Le ratio n'a de sens que rapporté à une référence consignée dans `state/attention.local.toml`.

## Sources

- `CLAUDE.md` introduction, §1, §3 et §6 ; `README.md`, « Why ».
- `projects.example.toml` (`attention_budget_ratio`), `state/attention.example.toml`.
- Commit `35357f4` (2026-11-14).
