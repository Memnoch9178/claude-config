# Performance — règles permanentes

- Mesurer avant d'optimiser. Nommer la métrique, la baseline et la cible ; sans mesure, une optimisation est une hypothèse.
- Supprimer d'abord le travail inutile : requêtes N+1, recalculs, sérialisations répétées, appels réseau dans une boucle.
- Mémoire bornée : streaming pour les gros fichiers, pagination, pas de collection non bornée en mémoire.
- Cache uniquement avec une stratégie d'invalidation explicite ; documenter la durée de vie et la clé.
- I/O parallèles quand elles sont indépendantes, avec limite de concurrence, timeout etannulation.
- API : pagination, compression, ETag, champs optionnels ; éviter les réponses non bornées.
- Frontend : découpage du bundle, chargement différé, images dimensionnées et compressées, polices limitées, moins d'hydratation.
- Base de données : index sur les colonnes filtrées et triées, EXPLAIN avant d'ajouter un index, migrations mesurées.
- Pas de micro-optimisation illisible sans gain mesuré ; préférer un algorithme ou une architecture meilleure.

**Pré-vol avant livraison :** baseline et après mesurés avec la même méthode, commande de mesure citée, gain réel ou « non mesuré » déclaré.
