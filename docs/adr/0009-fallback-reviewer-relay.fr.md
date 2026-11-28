# 0009. Relecteur de secours : relais vers une session Claude Code neuve

🇬🇧 [English](0009-fallback-reviewer-relay.md) | 🇫🇷 **Français**

- Statut : Acceptée
- Date : 2026-11-14 (premier commit qui l'enregistre)

## Contexte

Codex est le relecteur ([0003](0003-claude-code-pilots-codex-reviews.fr.md)). Quand il atteint sa
limite d'usage, les revues s'arrêtent.

## Décision

- Un relecteur de secours `review-claude` prend la revue : une session Claude Code neuve dans son
  propre onglet, distincte du pilote et de l'exécutant (identifiant de session différent), lancée
  pour une revue et fermée après.
- Déclencheurs : sur commande du propriétaire, ou automatiquement seulement si la mission
  l'autorise (`fallback_allowed`), que la tentative Codex pour ce cycle et ce SHA est terminée, et
  que `bin/aw codex-signal` renvoie `QUOTA_EXHAUSTED`. `ENDED` sans erreur de quota ou `AMBIGUOUS`
  ne basculent jamais automatiquement.
- Avant tout envoi, `bin/aw review-status <mission> <cycle> <sha>` empêche deux revues du même
  cycle et du même SHA (`REUSE`, `ACTIVE`, `NONE`) ; chaque tentative est consignée dans
  `state/reviews.local.toml` avec sa raison.
- Codex redevient le premier choix dès qu'il est disponible. Si une mission fixe
  `review_requires_codex = true`, un verdict de secours ne clôt jamais le cycle.

## Conséquences

- Les revues continuent quand Codex est indisponible, par une session distincte de l'exécutant ;
  la revue de secours est faite par Claude Code, le même outil que l'exécutant. Une mission qui a
  besoin d'un verdict Codex fixe `review_requires_codex = true`.
- Acheter des crédits ou changer de compte est hors périmètre.

## Sources

- `CLAUDE.md` §4b ; `README.md`, « Using several coding agents ».
- `bin/aw` (`codex-signal`, `review-status`, `review-log`) ; `missions.example.toml`
  (`fallback_allowed`, `review_requires_codex`) ; `projects.example.toml` (`[fallback_reviewer]`).
- Commit `35357f4` (2026-11-14).
