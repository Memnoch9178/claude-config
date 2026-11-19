# Documentation — règles permanentes

- La documentation se met à jour dans le même changement que le code ; une doc périmée est un défaut.
- README : objectif, prérequis, installation, commandes de lancement, de test et de déploiement, variables d'environnement, dépannage.
- API publique : signature, types, erreurs, exemple d'appel, limites et version.
- Commentaires : expliquer le pourquoi et les contraintes, pas répéter le code. Supprimer les commentaires morts.
- Décisions : ADR courte (contexte, options, décision, conséquences) dans le dépôt.
- Changement visible : entrée de changelog avec migration ou action requise.
- Exemples : exécutables et vérifiés, jamais copiés d'un ancien état. Commande affichée = commande qui fonctionne.
- Ne pas documenter de secret, d'identifiant réel ni de donnée personnelle.
- Documentation de configuration : nom de clé, type, défaut, obligatoire ou non, effet.
- Une ADR cite l'artefact autoritatif (contrat) et nomme explicitement toute divergence avec l'implémentation.
- Un message « wrote <path> » ne prouve pas la destination : vérifier l'artefact au chemin cité par la doc via une propriété qui change.

**Pré-vol avant livraison :** chaque comportement modifié est documenté, chaque commande citée a été exécutée ou est marquée « non vérifiée », aucune référence morte.
