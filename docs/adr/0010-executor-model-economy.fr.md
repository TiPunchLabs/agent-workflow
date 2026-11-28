# 0010. Économie de modèle : les exécutants délèguent le travail mécanique à des modèles moins chers

🇬🇧 [English](0010-executor-model-economy.md) | 🇫🇷 **Français**

- Statut : Acceptée
- Date : 2026-11-16 (décision du propriétaire)

## Contexte

Un exécutant tourne sur le modèle exigé par sa mission. Une grande part de son travail est
mécanique : lancer et surveiller des chaînes de tests, captures, analyse de journaux, recherches,
assemblage de rapports.

## Décision

- L'exécutant garde le modèle de la mission pour sa propre session, mais décide de façon autonome
  de déléguer des tâches à des sous-agents sur un modèle moins cher et adapté (par ex. Sonnet ou
  Haiku).
- Le travail mécanique et de vérification va par défaut au modèle moins cher ; les décisions de
  conception, artistiques et de code produit restent sur le modèle de la mission, sauf si elles
  sont purement mécaniques.
- Chaque passation le rappelle ; `report.md` liste chaque délégation (tâche, modèle du sous-agent)
  et confirme le modèle de la session de l'exécutant.
- Une mission qui a besoin d'une règle plus stricte le dit explicitement dans `mission.md`.

## Conséquences

- Le modèle coûteux n'est pas consommé par du travail mécanique.
- Les délégations sont visibles du relecteur via `report.md`.

## Sources

- `CLAUDE.md` §2 étape 3 (« Model economy (general principle, owner decision 2026-11-16) »).
- Commit `02b5e33` (2026-11-16, « docs(pilot): make model economy a general executor principle »).
