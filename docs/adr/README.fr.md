# Décisions d'architecture (ADR)

🇬🇧 [English](README.md) | 🇫🇷 **Français**

Pourquoi Agent Mission Workflow est construit et exploité ainsi. Chaque décision renvoie à un
fichier versionné, un commit ou une règle datée du propriétaire. Format et ajout d'un ADR :
[0001](0001-record-architecture-decisions.fr.md). Les règles de fonctionnement elles-mêmes sont
dans [`../../CLAUDE.fr.md`](../../CLAUDE.fr.md) et [`../../AGENTS.fr.md`](../../AGENTS.fr.md).

| # | Titre | Statut | Date |
|---|---|---|---|
| [0001](0001-record-architecture-decisions.fr.md) | Consigner les décisions d'architecture | Acceptée | 2026-11-28 |
| [0002](0002-codex-pilots.fr.md) | Codex pilote les missions | Remplacée par 0003 | non consignée (remplacée le 2026-11-14) |
| [0003](0003-claude-code-pilots-codex-reviews.fr.md) | Claude Code pilote et exécute, Codex relit | Acceptée | 2026-11-14 |
| [0004](0004-drive-agents-through-herdr.fr.md) | Piloter les agents via Herdr, pas par copier-coller | Acceptée | 2026-11-14 |
| [0005](0005-file-based-state.fr.md) | État en fichiers : registres locaux, modèles versionnés, registres en ajout seul | Acceptée | 2026-11-14 |
| [0006](0006-bin-aw-standard-library-only.fr.md) | `bin/aw` n'utilise que la bibliothèque standard Python | Acceptée | 2026-11-14 |
| [0007](0007-owner-reserved-decisions-and-review-cap.fr.md) | Décisions réservées au propriétaire, approbations à action unique, plafond de revues | Remplacée par 0017 | 2026-11-14 |
| [0008](0008-owner-attention-budget.fr.md) | Budget d'attention du propriétaire : au plus 20 % de la référence | Remplacée par 0017 | 2026-11-14 |
| [0009](0009-fallback-reviewer-relay.fr.md) | Relecteur de secours : relais vers une session Claude Code neuve | Acceptée | 2026-11-14 |
| [0010](0010-executor-model-economy.fr.md) | Économie de modèle : les exécutants délèguent le travail mécanique à des modèles moins chers | Acceptée | 2026-11-16 |
| [0011](0011-one-tab-per-agent-with-labels.fr.md) | Un onglet par agent de mission, étiqueté avec rôle, projet et sujet | Acceptée | 2026-11-20 |
| [0012](0012-bilingual-documentation.fr.md) | Chaque document versionné existe en anglais et en français | Acceptée | 2026-11-20 |
| [0013](0013-herdr-app-default-window-label-roles.fr.md) | Herdr App est la fenêtre de pilotage par défaut ; les rôles viennent des étiquettes de terminal | Acceptée | 2026-11-28 |
| [0014](0014-pre-approved-reviewer-wrappers.fr.md) | Enveloppes pré-autorisées pour le relecteur Codex | Remplacée par 0015 | 2026-11-28 |
| [0015](0015-installed-trusted-reviewer-wrappers.fr.md) | Les enveloppes du relecteur s'exécutent en copies installées de confiance | Acceptée | 2026-12-02 |
| [0016](0016-native-first.fr.md) | Natif d'abord — étendre ensuite — construire en dernier pour les évolutions d'AMW | Acceptée | 2026-12-04 |
| [0017](0017-proportionate-orchestration.fr.md) | Orchestration proportionnée : session directe ou mission, mandat délimité, revue selon le risque | Acceptée | 2026-12-30 |
| [0018](0018-codex-reviewer-permissions.fr.md) | Le relecteur Codex n'écrit que sa revue et demande au propriétaire | Acceptée | 2026-12-30 |

Les dates de 0004 à 0009 sont celles du premier commit qui enregistre la décision (`35357f4`) ;
voir chaque décision.
