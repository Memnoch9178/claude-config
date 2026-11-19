# Tests — règles permanentes

- Tester le comportement observable, pas l'implémentation interne. Un test doit échouer pour une seule raison et être déterministe.
- Pas de réseau, d'horloge réelle ni de base partagée dans les tests unitaires : injecter des doubles ou utiliser un environnement jetable.
- Un double qui ne connaît que le chemin heureux certifie le chemin heureux. Modéliser aussi les réponses d'échec du pair (erreur, timeout, fermeture, non-200).
- Chaque correction de bug ajoute un test de régression qui échoue avant et passe après.
- Couvrir les cas limites : vide, nul, borne, doublon, concurrence, très grande entrée, caractères non ASCII.
- Contrats entre composants : test d'intégration ou de bout en bout, avec une table producteur → consommateur pour chaque champ.
- Protocole, privilèges, conteneurs, SQL : un test sur le moteur réel et des ressources jetables, avec les drapeaux de production ; un faux ne modélise pas le noyau.
- Exécuter la commande de test réelle du projet (pas une commande inventée) et citer la sortie. Distinguer « absent », « non exécuté » et « réussi ».
- Ne jamais désactiver, ignorer ou affaiblir un test pour faire passer la porte qualité.
- Une gate ne certifie que ce qu'elle a mesuré : « absent » signifie « sondé et non trouvé » ; compter et rapporter les tests et sous-tests sautés ; ne jamais terminer une commande de gate par un filtre sans capter le code de sortie à part (pipefail ou `$?` explicite) ; du code couvert uniquement par des tests sautés est NON VÉRIFIÉ.
- Une exigence déclarée vérifiée prouve chaque facette de son énoncé (environnement, dépendance réelle, persistance), pas seulement l'existence d'un test qui passe.
- « Lecture seule » se prouve arbre inchangé après exécution : désactiver caches et bytecode (`PYTHONDONTWRITEBYTECODE=1`, `-p no:cacheprovider`) et vérifier l'arbre.
- Une sonde de readiness prouve ce dont l'étape suivante dépend (une requête réelle sur la base cible), pas un socket qui répond.
- Valider chaque instance livrée avec le validateur réel, pas seulement méta-valider le schéma ; un contrat est complet quand le premier consommateur réel s'écrit sans inventer de champ (walking skeleton).

**Pré-vol avant livraison :** nommer la commande exacte lancée, coller le résultat, lister les tests non exécutés et pourquoi.
