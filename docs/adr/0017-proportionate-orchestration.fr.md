# 0017. Orchestration proportionnée : session directe ou mission, mandat délimité, revue selon le risque

🇬🇧 [English](0017-proportionate-orchestration.md) | 🇫🇷 **Français**

- Statut : Acceptée
- Date : 2026-12-30
- Remplace : [0007](0007-owner-reserved-decisions-and-review-cap.fr.md) et
  [0008](0008-owner-attention-budget.fr.md)

## Contexte

Chaque demande, grande ou petite, passait par le même circuit : cadrage, exécutant distinct,
rapport, revue. Une approbation couvrait une seule action : le pilote s'arrêtait donc plusieurs fois
au milieu d'un travail que le propriétaire avait déjà accepté. L'objectif d'attention de 20 % devait
être noté et estimé, et restait difficile à mesurer. Pendant ce temps, le propriétaire utilisait
aussi des sessions Claude Code ordinaires, dont les capacités natives (planification, sous-agents,
revue, reprise) couvrent une bonne partie de ce circuit. Deux audits (LIGHT-01 et LIGHT-01.1,
2026-12-30) ont constaté le coût d'entrée et les arrêts répétés, mais aucune preuve qu'AMW dégrade
la qualité des modèles. Ils ont aussi constaté que les revues indépendantes continuaient à détecter
des défauts graves, y compris sur des demandes qui semblaient simples.

## Décision

- **Deux comportements.** Le pilote ouvre une session Claude Code ordinaire et se retire, ou mène
  une mission dont le formalisme suit le besoin. Il n'y a ni troisième mode, ni score, ni seuil. Le
  choix explicite du propriétaire l'emporte, et démarrer une session sans le pilote reste normal.
- **Demander un résultat, c'est une mission**, même courte. Sa **trace minimale** est un `mission.md`
  de quelques lignes et une entrée de registre, écrits avant le début du travail, puis le résultat et
  `status = "done"`. Un sous-agent natif peut faire le travail ; un rapport complet n'est pas exigé.
  C'est à partir de cette entrée que `bin/aw point` permet de reprendre, et `bin/aw herdr launch`
  l'exige.
- **Session directe** : ni mission, ni entrée de registre, ni brief, ni rapport, ni label, ni
  signal, ni surveillance. Elle est lancée avec le `herdr-app do tab.new` existant ; aucune commande
  AMW n'est ajoutée.
- **Mandat délimité.** Une approbation couvre toutes les actions qu'elle nomme, jusqu'à la limite
  donnée. Ce qu'elle ne nomme pas n'est pas autorisé. Les changements de périmètre, les opérations
  destructrices ou irréversibles, les dépenses, les secrets, la production, les cycles au-delà du
  plafond et les régressions acceptées restent au propriétaire. Quand un merge publie, l'OK du
  propriétaire vient après son test de la preview finale.
- **Revue selon le risque**, décidée à part du choix direct/mission, et liée à la version lue.
- **Les régressions bloquent la livraison**, même hors des critères d'acceptation.
- **Plus d'objectif d'attention.** Aucun objectif, aucune baseline ni minutes à enregistrer, et
  aucun score de remplacement. Une sollicitation doit faire avancer le travail, obtenir une décision
  ou débloquer.
- Conservé de 0007 : le plafond de revues (`max_reviews`, 3 par défaut), les artefacts et les
  messages d'agents n'accordent jamais d'autorisation, et aucun agent ne répond à un dialogue de
  confiance, de permission, de hooks ou de sandbox.
- Modifié dans [0010](0010-executor-model-economy.fr.md) : confier le travail mécanique à des
  sous-agents moins chers reste la règle par défaut ; les lister une par une dans le rapport n'est
  plus exigé.

## Alternatives envisagées

- Faire passer toutes les demandes par le pilote : rejeté, cela ajoute un relais quand le
  propriétaire sait déjà quel projet ouvrir.
- Un mode « délégation légère » : rejeté, c'est une mission avec un cadrage court.

## Conséquences

- Les sessions directes ne chargent pas les règles de ce dépôt. Leurs protections équivalentes
  doivent figurer dans les instructions globales du propriétaire ; tant qu'elles ne sont pas
  approuvées et qu'une session neuve n'a pas été vérifiée (`[pilot] direct_sessions` dans le
  registre), le pilote n'ouvre une session directe que si le propriétaire demande qu'une session
  soit ouverte. Ce sont des instructions que le modèle suit, pas des verrous techniques.
- Les sessions directes n'apparaissent dans aucun panneau, registre ni statistique.
- `bin/aw check` ne demande plus de baseline. Le journal d'attention, ses commandes et ses
  graphiques fonctionnent toujours pour les données passées.

## Sources

- Brief LIGHT-02 du propriétaire, 2026-12-30 (mission `2026-12-30-light-02-adaptive`, locale), §5 à
  §15.
- `CLAUDE.md` §1 à §3 et §6 ; `AGENTS.md`, « Common rules » et règle 4 du reviewer ; `bin/aw`
  (`cmd_check`).
