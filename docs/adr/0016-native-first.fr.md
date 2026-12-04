# 0016. Natif d'abord — étendre ensuite — construire en dernier

🇬🇧 [English](0016-native-first.md) | 🇫🇷 **Français**

- Statut : Acceptée
- Date : 2026-12-04

## Contexte

Le programme AMW Native Herdr Evolution (S1–S4, fusionné par les PR #13, #15, #16, #17) a fait
passer la fenêtre du pilote sur des capacités que Herdr App fournit déjà : les mods `files` et
`changes`, les onglets `stack`, les options de layout, les overlays `mod.open`, `notify`, la
palette de commandes (`palette` dans `mod.json`) et `TextView.markdown`. Chaque étape a d'abord
vérifié ce que la plateforme offre réellement (versions, sondes en bac à sable), puis n'a écrit
que la partie manquante. C'est pourquoi ce dépôt ne contient ni palette AMW, ni écran de
réglages, ni explorateur de fichiers, ni visionneuse de diff, ni moteur Markdown, ni collecteur
de métriques. La règle a été appliquée étape par étape sans être écrite nulle part : une mission
future pourrait donc reconstruire ce que la plateforme possède déjà.

## Décision

Quand une mission modifie AMW lui-même (sa fenêtre, son outillage, son workflow), le pilote la
cadre dans cet ordre et en écrit le résultat dans `mission.md` :

1. Nommer le besoin.
2. Chercher une capacité native (Herdr App, herdr-core, Claude Code, Codex) et vérifier qu'elle
   fonctionne réellement dans la version installée, en bac à sable si besoin.
3. La réutiliser quand elle apporte une vraie valeur ; remplacer ou simplifier un mécanisme AMW
   existant quand c'est possible.
4. Écrire une adaptation légère quand le natif est proche mais insuffisant.
5. Construire une fonction spécifique seulement si les capacités natives ne suffisent pas.
6. Consigner l'arbitrage : ce qui est réutilisé, adapté, construit, et pourquoi.

La règle tient en un seul endroit des instructions du pilote (`CLAUDE.md` §2, étape 1). Elle
n'ajoute ni skill, ni fichier de gouvernance, ni veille automatique des nouvelles versions.

## Conséquences

- Le cadrage d'une évolution d'AMW commence par une courte vérification des capacités ; les
  versions sont vérifiées, pas mises à niveau, sauf si la mission le demande.
- Une capacité native documentée mais non démontrée compte comme « à explorer », pas comme
  adoptée.
- Les missions de projet (sites, applications, contenus) ne sont pas concernées.
- Preuves du programme : `evidence/missions/2026-12-04-herdr-native-global/g02-native-matrix.md`
  (dossier de mission local, non versionné).
